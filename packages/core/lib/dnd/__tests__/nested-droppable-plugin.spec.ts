import type { DragDropManager } from "@dnd-kit/dom";

import {
  findDeepestCandidate,
  getPointerCollisions,
  getPointerTargetElement,
} from "../NestedDroppablePlugin";
import { GlobalPosition } from "../../global-position";
import { rootAreaId, rootDroppableId } from "../../root-droppable-id";

const createFrameDocument = () => {
  const iframe = document.createElement("iframe");
  iframe.id = "preview-frame";
  document.body.appendChild(iframe);

  return iframe.contentDocument!;
};

describe("getPointerTargetElement", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("returns element targets unchanged", () => {
    const element = document.createElement("div");
    document.body.appendChild(element);

    expect(getPointerTargetElement(element)).toBe(element);
  });

  it("returns null when there is no target", () => {
    expect(getPointerTargetElement(null)).toBeNull();
  });

  it("returns the root element when the target is the iframe document", () => {
    // Firefox targets pointer events at the iframe document while dragging
    // outside the canvas, and a Document has no ownerDocument
    const frameDocument = createFrameDocument();

    expect(frameDocument.ownerDocument).toBeNull();

    const target = getPointerTargetElement(frameDocument);

    expect(target).toBe(frameDocument.documentElement);
    expect(target?.ownerDocument).toBe(frameDocument);
  });

  it("returns the root element when the target is the host document", () => {
    expect(getPointerTargetElement(document)).toBe(document.documentElement);
  });

  it("finds a candidate without throwing for a document target", () => {
    const frameDocument = createFrameDocument();
    const elementsFromPoint = jest.fn(() => [] as Element[]);
    frameDocument.elementsFromPoint = elementsFromPoint;

    const manager = {
      registry: { droppables: new Map() },
      dragOperation: { source: null },
    } as unknown as DragDropManager;

    const position = new GlobalPosition(
      getPointerTargetElement(frameDocument)!,
      { x: -20, y: 40 }
    );

    expect(findDeepestCandidate(position, manager)).toEqual({
      zone: rootDroppableId,
      area: rootAreaId,
    });
    expect(elementsFromPoint).toHaveBeenCalledWith(-20, 40);
  });
});

describe("getPointerCollisions", () => {
  let originalElementsFromPoint: typeof document.elementsFromPoint;

  beforeEach(() => {
    originalElementsFromPoint = document.elementsFromPoint;
  });

  afterEach(() => {
    document.body.innerHTML = "";
    document.elementsFromPoint = originalElementsFromPoint;
  });

  const mockRect = (
    element: Element,
    rect: { left: number; top: number; width: number; height: number }
  ) => {
    element.getBoundingClientRect = () => ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    });
  };

  const setupStack = (
    stack: Element[],
    registry: Map<string, unknown>
  ): { position: GlobalPosition; manager: DragDropManager } => {
    const target = document.createElement("div");
    document.body.appendChild(target);

    document.elementsFromPoint = jest.fn(() => stack);

    const position = new GlobalPosition(target, { x: 500, y: 500 });
    const manager = {
      registry: { droppables: registry },
      dragOperation: { source: null },
    } as unknown as DragDropManager;

    return { position, manager };
  };

  it("maps nested dropzone elements to registered droppables", () => {
    const deep = document.createElement("div");
    deep.setAttribute("data-puck-dropzone", "Panel-2:items");
    const outer = document.createElement("div");
    outer.setAttribute("data-puck-dropzone", "Row-1:items");

    mockRect(deep, { left: 100, top: 100, width: 800, height: 800 });
    mockRect(outer, { left: 0, top: 0, width: 1000, height: 1000 });

    const deepDroppable = { id: "Panel-2:items" };
    const outerDroppable = { id: "Row-1:items" };
    const registry = new Map([
      ["Panel-2:items", deepDroppable],
      ["Row-1:items", outerDroppable],
    ]);

    const { position, manager } = setupStack([deep, outer], registry);
    const collisions = getPointerCollisions(position, manager);

    expect(collisions).toEqual([deepDroppable, outerDroppable]);
  });

  it("skips dropzones outside the BUFFER-contracted box", () => {
    const edge = document.createElement("div");
    edge.setAttribute("data-puck-dropzone", "Panel-edge:items");
    // Box far from the pointer at (500, 500); contraction by BUFFER keeps it out.
    mockRect(edge, { left: 0, top: 0, width: 100, height: 100 });

    const edgeDroppable = { id: "Panel-edge:items" };
    const registry = new Map([["Panel-edge:items", edgeDroppable]]);

    const { position, manager } = setupStack([edge], registry);

    expect(getPointerCollisions(position, manager)).toEqual([]);
  });
});
