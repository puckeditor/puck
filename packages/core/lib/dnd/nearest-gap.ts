import { getDistanceToSegment } from "../math";
import {
  getItemEdgeAccessors,
  resolveItemFlow,
  resolveZoneFlow,
} from "./resolve-flow";

type Point = { x: number; y: number };

type GapCandidate = {
  index: number;
  // Whether the gap sits between items that are side by side.
  horizontal: boolean;
  // A line segment describing the gap, ordered so x1 <= x2 and y1 <= y2.
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // The cross-axis band of the row/column (row/column) the gap belongs to, taken
  // from its neighbor items' cross extents (for horizontal -> top/bottom, vertical -> left/right).
  // Used to prioritize gaps that share the pointer's row/column over geometrically nearer gaps in adjacent lanes.
  laneStart: number;
  laneEnd: number;
};

/**
 * Returns the insertion index in the content ids whose gap is nearest the pointer in the screen.
 *
 * Selection follows the zone's resolved flow: gaps in the row (or column, for
 * vertical flows) under the pointer win over geometrically nearer gaps in
 * adjacent rows/columns, so dragging along a row targets that row's previous
 * and next gaps rather than flipping to the row above or below. When the
 * pointer sits in no lane (between rows, or in zone padding), the nearest gap
 * overall wins.
 *
 * Block zones can mix lines of inline items with stacked blocks. There, the
 * line under the pointer wins over the blocks above and below it.
 *
 * @param zoneEl The dropzone element in the DOM. This contains the items.
 * @param pointer The pointer position in viewport coordinates.
 * @param contentIds The content ids of all items in the zone, in order.
 * @returns The index of the nearest gap, or null if no gaps exist (i.e., the zone is not on screen).
 */
export const getNearestGapIndex = (
  zoneEl: Element,
  pointer: Point,
  contentIds: string[]
): number | null => {
  const win = zoneEl.ownerDocument.defaultView;

  if (!win) return null;

  const zoneStyle = win.getComputedStyle(zoneEl);
  const zoneFlow = resolveZoneFlow(zoneEl, win, zoneStyle);

  const indexById = new Map(contentIds.map((id, index) => [id, index]));

  // Get the rendered items in order of their content index, excluding the flying drag element and any placeholder clones.
  // Rendered items are mapped back to their real content indices via `contentIds`, because
  // virtualized zones only render a window of their content, so DOM order can't be used as the index directly.
  const rendered = Array.from(
    zoneEl.querySelectorAll(
      ":scope > [data-puck-component]:not([data-dnd-dragging]):not([data-dnd-placeholder])"
    )
  )
    .map((el) => ({
      index: indexById.get(el.getAttribute("data-puck-component") ?? "") ?? -1,
      el,
    }))
    .filter((item) => item.index !== -1)
    .sort((a, b) => a.index - b.index)
    .map(({ index, el }) => ({
      index,
      rect: el.getBoundingClientRect(),
      edges: getItemEdgeAccessors(
        resolveItemFlow(el, zoneFlow, win, zoneStyle)
      ),
    }));

  type RenderedItem = (typeof rendered)[number];

  // No rendered items means the first position is the only option, so return 0.
  if (rendered.length === 0) return 0;

  // A gap is a line perpendicular to the main axis at `main`, spanning the
  // full cross-axis extent of the closest item (neighbor). Its lane band is
  // the union of the given neighbors' cross extents, so mixed-size neighbors
  // both count towards the gap's row/column.
  const getGapAt = (
    index: number,
    horizontal: boolean,
    main: number,
    cross: DOMRect,
    lane: DOMRect[] = [cross]
  ): GapCandidate => {
    let lane1 = Infinity;
    let lane2 = -Infinity;

    for (const rect of lane) {
      lane1 = Math.min(lane1, horizontal ? rect.top : rect.left);
      lane2 = Math.max(lane2, horizontal ? rect.bottom : rect.right);
    }

    return horizontal
      ? {
          index,
          horizontal,
          x1: main,
          x2: main,
          y1: cross.top,
          y2: cross.bottom,
          laneStart: lane1,
          laneEnd: lane2,
        }
      : {
          index,
          horizontal,
          x1: cross.left,
          x2: cross.right,
          y1: main,
          y2: main,
          laneStart: lane1,
          laneEnd: lane2,
        };
  };

  const candidates: GapCandidate[] = [];

  const createEdgeCandidate = (
    index: number,
    { rect, edges }: RenderedItem,
    side: "before" | "after"
  ) => {
    const main = side === "before" ? edges.start(rect) : edges.end(rect);

    return getGapAt(index, edges.horizontal, main, rect);
  };

  // Generate a list of all drop candidates.
  for (let i = 0; i <= rendered.length; i++) {
    const prev = rendered[i - 1];
    const next = rendered[i];

    if (!next) {
      // After the last rendered item. Get the end of the previous item as the drop position.
      candidates.push(createEdgeCandidate(prev.index + 1, prev, "after"));
    } else if (!prev) {
      // Before the first rendered item. Get the start of the next item as the drop position.
      candidates.push(createEdgeCandidate(next.index, next, "before"));
    } else if (next.index - prev.index > 1) {
      // The items between these two are virtualized out: expose both edges as
      // separate drop positions.
      candidates.push(createEdgeCandidate(prev.index + 1, prev, "after"));
      candidates.push(createEdgeCandidate(next.index, next, "before"));
    } else if (
      prev.edges.horizontal !== next.edges.horizontal ||
      !next.edges.isBefore(
        next.edges.end(prev.rect),
        next.edges.start(next.rect)
      )
    ) {
      // The flow wraps between these items (row wrap in horizontal zones,
      // column wrap in vertical ones like `flex-flow: column wrap`), or an
      // inline item meets a block one: expose the end of the previous lane and
      // the start of the next as the same drop position (they share the same
      // index).
      candidates.push(createEdgeCandidate(next.index, next, "before"));
      candidates.push(createEdgeCandidate(next.index, prev, "after"));
    } else {
      // Adjacent items: expose midpoint of the gap between them as the drop position.
      const { horizontal, start, end } = next.edges;
      const mid = (end(prev.rect) + start(next.rect)) / 2;

      candidates.push(
        getGapAt(next.index, horizontal, mid, next.rect, [prev.rect, next.rect])
      );
    }
  }

  let nearest: GapCandidate | null = null;
  let nearestDistance = Infinity;
  let nearestInLane: GapCandidate | null = null;
  let nearestInLaneDistance = Infinity;

  for (const candidate of candidates) {
    const distance = getDistanceToSegment(pointer, candidate);
    // The pointer's cross-axis coordinate, used to test lane membership.
    const cross = candidate.horizontal ? pointer.y : pointer.x;

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = candidate;
    }

    if (cross < candidate.laneStart || cross > candidate.laneEnd) continue;

    // Blocks span the zone's width, so their lanes also cover any line of
    // inline items the pointer is on. The line wins, whatever the distance.
    const isNearer =
      nearestInLane && nearestInLane.horizontal !== candidate.horizontal
        ? candidate.horizontal
        : distance < nearestInLaneDistance;

    if (isNearer) {
      nearestInLaneDistance = distance;
      nearestInLane = candidate;
    }
  }

  return (nearestInLane ?? nearest)?.index ?? null;
};
