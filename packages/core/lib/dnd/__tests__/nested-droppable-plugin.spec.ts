import type { DragDropManager } from "@dnd-kit/dom";

import {
  createNestedDroppablePlugin,
  findDeepestCandidate,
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

describe("createNestedDroppablePlugin", () => {
  const originalElementsFromPoint = document.elementsFromPoint;

  let onChange: jest.Mock;
  let plugin: { destroy: () => void };

  const createRoot = (id: string) => {
    const root = document.createElement("div");
    root.id = id;

    const child = document.createElement("div");
    root.appendChild(child);
    document.body.appendChild(root);

    return { root, child };
  };

  const movePointerOver = (elements: Element[]) => {
    document.elementsFromPoint = () => elements;

    elements[0].dispatchEvent(new MouseEvent("pointermove", { bubbles: true }));

    // The handler is throttled
    jest.advanceTimersByTime(50);
  };

  beforeEach(() => {
    jest.useFakeTimers();

    onChange = jest.fn();

    const manager = {
      registry: { droppables: new Map() },
      dragOperation: { source: null },
    } as unknown as DragDropManager;

    const NestedDroppablePlugin = createNestedDroppablePlugin(
      { onChange },
      "puck-1"
    );

    plugin = new NestedDroppablePlugin(manager);
  });

  afterEach(() => {
    plugin.destroy();
    jest.useRealTimers();
    document.elementsFromPoint = originalElementsFromPoint;
    document.body.innerHTML = "";
  });

  it("reports changes when the pointer is over the root element", () => {
    const { root } = createRoot("puck-1");

    movePointerOver([root, document.body]);

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reports changes when the pointer is over a child positioned outside of the root element", () => {
    const { child } = createRoot("puck-1");

    // The root element isn't under the pointer, as absolute children don't
    // contribute to its size
    movePointerOver([child, document.body]);

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reports changes when another element in the document shares the root id", () => {
    // useId is only unique within a single React root
    createRoot("puck-1");
    const { root } = createRoot("puck-1");

    movePointerOver([root, document.body]);

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("ignores the pointer when it's over another Puck instance", () => {
    createRoot("puck-1");
    const { root, child } = createRoot("puck-2");

    movePointerOver([child, root, document.body]);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("ignores the pointer when it's outside of the root element", () => {
    createRoot("puck-1");

    movePointerOver([document.body]);

    expect(onChange).not.toHaveBeenCalled();
  });
});
