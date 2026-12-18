import type { DropAnimationFunction } from "@dnd-kit/dom";
import {
  DOMRectangle,
  getComputedStyles,
  parseTranslate,
} from "@dnd-kit/dom/utilities";
import { getFrame } from "../get-frame";
import {
  COMMIT_ANIMATION,
  prefersReducedMotion,
  waitForCommit,
} from "./commit-animation";
import { getComponentSelector } from "../dom-selectors";

type DropAnimationContext = Parameters<DropAnimationFunction>[0];

type TargetDrop = {
  itemId?: string;
  targetZone: string;
  getExpectedOrder: () => string[];
};

const getFrameTransform = (element: Element, boundary: Element | null) => {
  const transform = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
  let frame = element.ownerDocument.defaultView
    ?.frameElement as HTMLIFrameElement | null;

  while (frame && frame !== boundary) {
    const rect = frame.getBoundingClientRect();
    const scaleX = frame.offsetWidth ? rect.width / frame.offsetWidth : 1;
    const scaleY = frame.offsetHeight ? rect.height / frame.offsetHeight : 1;

    transform.x += rect.left;
    transform.y += rect.top;
    transform.scaleX *= scaleX;
    transform.scaleY *= scaleY;
    frame = frame.ownerDocument.defaultView
      ?.frameElement as HTMLIFrameElement | null;
  }

  return transform;
};

const getRectInDocument = (element: HTMLElement, doc: Document) => {
  const rect = element.getBoundingClientRect();

  if (element.ownerDocument === doc) {
    return rect;
  }

  const transform = getFrameTransform(
    element,
    doc.defaultView?.frameElement ?? null
  );

  return {
    left: rect.left * transform.scaleX + transform.x,
    top: rect.top * transform.scaleY + transform.y,
    width: rect.width * transform.scaleX,
    height: rect.height * transform.scaleY,
  };
};

/**
 * Runs the `"fluid"` drop animation.
 */
export const runFallbackDropAnimation: DropAnimationFunction = ({
  element,
  feedbackElement,
  placeholder,
  translate,
}) => {
  if (prefersReducedMotion(feedbackElement.ownerDocument)) return;

  const target = placeholder ?? element;

  // Skip the (costly) frame transform when both elements live in the same
  // document, matching dnd-kit's default.
  const sameFrame = feedbackElement.ownerDocument === target.ownerDocument;
  const options = { frameTransform: sameFrame ? null : undefined };
  const current = new DOMRectangle(feedbackElement, options);
  const final = new DOMRectangle(target, options);

  const currentTranslate =
    parseTranslate(getComputedStyles(feedbackElement).translate) ?? translate;

  // Centre-align the feedback onto the target, matching dnd-kit's default.
  const finalTranslate = {
    x: currentTranslate.x - (current.center.x - final.center.x),
    y: currentTranslate.y - (current.center.y - final.center.y),
  };

  feedbackElement.setAttribute("data-dnd-dropping", "");

  return feedbackElement
    .animate(
      {
        translate: [
          `${currentTranslate.x}px ${currentTranslate.y}px 0`,
          `${finalTranslate.x}px ${finalTranslate.y}px 0`,
        ],
      },
      COMMIT_ANIMATION
    )
    .finished.catch(() => undefined)
    .then(() => {
      feedbackElement.removeAttribute("data-dnd-dropping");
    });
};

type StyleProperty = "visibility" | "opacity";

type SharedHide = {
  prevValue: string;
  prevPriority: string;
  refs: number;
};

// Shared across concurrent glides. Without ref-counting, a second glide hiding
// an element the first glide already hid would snapshot the first glide's value
// as the "original" and restore to it on cleanup, leaving the element hidden.
const sharedHides = new WeakMap<HTMLElement, Map<StyleProperty, SharedHide>>();

const releaseHide = (node: HTMLElement, property: StyleProperty) => {
  const byProperty = sharedHides.get(node);
  const record = byProperty?.get(property);

  if (!record) return;

  record.refs -= 1;
  if (record.refs > 0) return;

  if (record.prevValue === "") {
    node.style.removeProperty(property);
  } else {
    node.style.setProperty(property, record.prevValue, record.prevPriority);
  }
  byProperty?.delete(property);
};

// Acquires one hide of `property` on `el`. The returned release restores the
// original inline declaration only once every glide sharing the hide is done.
const acquireHide = (
  el: Element | null | undefined,
  property: StyleProperty,
  value: string
): (() => void) => {
  // Duck-type rather than `instanceof HTMLElement`: the canvas lives in a
  // preview iframe whose elements belong to another window realm.
  if (!el || !(el as HTMLElement).style) return () => undefined;
  const node = el as HTMLElement;

  let byProperty = sharedHides.get(node);
  if (!byProperty) {
    byProperty = new Map();
    sharedHides.set(node, byProperty);
  }

  const existing = byProperty.get(property);
  if (existing) {
    existing.refs += 1;
    return () => releaseHide(node, property);
  }

  byProperty.set(property, {
    prevValue: node.style.getPropertyValue(property),
    prevPriority: node.style.getPropertyPriority(property),
    refs: 1,
  });
  node.style.setProperty(property, value, "important");

  return () => releaseHide(node, property);
};

/**
 * Tracks the inline hides owned by a single glide so each element/property is
 * acquired once even when reconciliation runs repeatedly.
 */
const createGlideHider = () => {
  const releases: Array<() => void> = [];
  const seen = new WeakMap<HTMLElement, Set<StyleProperty>>();

  const hide = (
    el: Element | null | undefined,
    property: StyleProperty,
    value: string
  ) => {
    if (!el || !(el as HTMLElement).style) return;
    const node = el as HTMLElement;

    let properties = seen.get(node);
    if (!properties) {
      properties = new Set();
      seen.set(node, properties);
    }
    if (properties.has(property)) return;
    properties.add(property);

    releases.push(acquireHide(node, property, value));
  };

  const hideAll = (
    doc: Document,
    selector: string,
    property: StyleProperty,
    value: string
  ) => {
    doc
      .querySelectorAll<HTMLElement>(selector)
      .forEach((el) => hide(el, property, value));
  };

  const restore = () => {
    for (const release of releases) release();
    releases.length = 0;
  };

  return { hide, hideAll, restore };
};

/**
 * Runs the `"static"` drop animation.
 *
 * Commits a valid drop immediately, then glides a visual copy from the
 * pointer to the final rendered item in the canvas.
 */
export const runTargetDropAnimation = ({
  feedbackElement,
  itemId,
  targetZone,
  getExpectedOrder,
}: {
  feedbackElement: HTMLElement;
  itemId?: string;
  targetZone: string;
  getExpectedOrder: () => string[];
}) => {
  const overlayDoc = feedbackElement.ownerDocument;
  const targetDoc = getFrame() ?? overlayDoc;

  if (prefersReducedMotion(overlayDoc)) return;

  const rect = feedbackElement.getBoundingClientRect();
  const initialExpectedOrder = getExpectedOrder();
  const copy = feedbackElement.cloneNode(true) as HTMLElement;

  copy.removeAttribute("id");
  copy.removeAttribute("popover");
  copy.removeAttribute("data-puck-component");
  copy.removeAttribute("data-puck-dnd");
  copy.removeAttribute("data-puck-overlay");
  copy.removeAttribute("data-dnd-dragging");
  copy.setAttribute("inert", "true");

  Object.assign(copy.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    overflow: "hidden",
    pointerEvents: "none",
    transform: "none",
    transition: "none",
    translate: "none",
    zIndex: "2147483647",
  });

  const hider = createGlideHider();
  // Component selectors that must stay hidden for the whole glide. The source
  // id is known up front; the committed id is added once the item renders.
  const componentSelectors: string[] = [];
  if (itemId) {
    componentSelectors.push(getComponentSelector(itemId));
  }

  const OVERLAY_SELECTOR = "[data-puck-overlay]";

  // Re-applies the hides to every currently matching node. This is the CSSOM
  // counterpart of the old persistent selector rule.
  const syncHidden = () => {
    for (const selector of componentSelectors) {
      hider.hideAll(targetDoc, selector, "visibility", "hidden");
    }
    hider.hideAll(targetDoc, OVERLAY_SELECTOR, "opacity", "0");
  };

  syncHidden();

  // React can unmount/remount the target (cross-zone moves key children by id
  // under different zone parents) and the action overlay can mount after the
  // commit frame. Keep those newly inserted matching nodes hidden until cleanup.
  const ObserverCtor =
    targetDoc.defaultView?.MutationObserver ??
    (typeof MutationObserver !== "undefined" ? MutationObserver : undefined);
  const observer = ObserverCtor
    ? new ObserverCtor(() => syncHidden())
    : undefined;
  observer?.observe(targetDoc.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-puck-component", "data-puck-overlay"],
  });

  overlayDoc.body.appendChild(copy);

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    observer?.disconnect();
    copy.remove();
    hider.restore();
  };

  waitForCommit(
    targetDoc,
    {
      zones: [targetZone],
      itemId,
      targetZone,
      getExpectedOrder,
      initialExpectedOrder,
    },
    (committed) => {
      if (!committed) {
        cleanup();

        return;
      }

      // Hide the committed node immediately. On a cross-zone move this is a
      // freshly remounted node, so it may differ from the one hidden at start.
      hider.hide(committed, "visibility", "hidden");
      const committedId = committed.getAttribute("data-puck-component");
      if (committedId) {
        const selector = getComponentSelector(committedId);
        if (!componentSelectors.includes(selector)) {
          componentSelectors.push(selector);
        }
      }
      syncHidden();

      const final = getRectInDocument(committed, overlayDoc);

      // Glide with `left`/`top` rather than a `translate` keyframe. WebKit runs
      // accelerated properties (translate) on the compositor but width/height
      // on the main thread, and the post-drop React commit blocks the main
      // thread, so on Safari the translate races ahead of the width changes and
      // the still-narrow clone swept sideways before the size caught up.
      copy
        .animate(
          {
            left: [`${rect.left}px`, `${final.left}px`],
            top: [`${rect.top}px`, `${final.top}px`],
            width: [`${rect.width}px`, `${final.width}px`],
            height: [`${rect.height}px`, `${final.height}px`],
          },
          { ...COMMIT_ANIMATION, fill: "forwards" }
        )
        .finished.catch(() => undefined)
        .then(cleanup);
    }
  );
};

/**
 * Sends valid committed drops to their rendered destination and canceled or
 * invalid drops back to dnd-kit's source placeholder.
 */
export const runDropAnimation = (
  context: DropAnimationContext,
  target?: TargetDrop
) => {
  const operation = context.source.manager?.dragOperation;
  const aborted =
    (operation?.canceled ?? false) || operation?.target?.type === "void";

  if (!aborted && target) {
    runTargetDropAnimation({
      ...target,
      feedbackElement: context.feedbackElement as HTMLElement,
    });

    // Resolve immediately so dnd-kit commits and cleans up while the visual
    // copy independently glides to the newly rendered component.
    return;
  }

  return runFallbackDropAnimation(context);
};
