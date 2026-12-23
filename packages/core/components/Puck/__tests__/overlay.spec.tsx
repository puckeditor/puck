import { act, cleanup, fireEvent, render } from "@testing-library/react";
import * as React from "react";
import { Config, Data } from "../../../types";
import "@testing-library/jest-dom";

jest.mock("../styles.module.css");

jest.mock("@dnd-kit/react", () => {
  const original = jest.requireActual("@dnd-kit/react");
  return {
    ...original,
    DragDropProvider: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
    useDroppable: () => ({ ref: () => undefined }),
    useDraggable: () => ({ ref: () => undefined, isDragging: false }),
  };
});

// Lets the tests say which component dnd-kit is dragging
let mockDraggingId: string | null = null;
const mockListeners = new Set<() => void>();

jest.mock("@dnd-kit/react/sortable", () => {
  const { useRef, useSyncExternalStore } = jest.requireActual("react");

  return {
    useSortable: ({ id }: { id: string }) => {
      const sortable = useRef({ droppable: {}, draggable: {} }).current;
      const ref = useRef(() => undefined).current;

      const isDragging = useSyncExternalStore(
        (cb: () => void) => {
          mockListeners.add(cb);
          return () => mockListeners.delete(cb);
        },
        () => mockDraggingId === id
      );

      return { ref, handleRef: ref, isDragging, isDragSource: false, sortable };
    },
  };
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }),
});

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(global as any).ResizeObserver = ResizeObserver;

import { Puck } from "../index";
import { AppStoreApi } from "../../../store";

const getAppStore = () =>
  (window as any).__PUCK_INTERNAL_DO_NOT_USE.appStore as AppStoreApi;

// Long enough for the overlay's timers and transitions to settle
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

const setDragging = async (id: string | null) => {
  await act(async () => {
    mockDraggingId = id;
    mockListeners.forEach((cb) => cb());

    getAppStore()
      .getState()
      .dispatch({ type: "setUi", ui: { isDragging: !!id } });
  });
  await settle();
};

const config: Config = {
  components: { Card: { render: () => <div>Card</div> } },
};

const data: Data = {
  root: { props: {} },
  content: [{ type: "Card", props: { id: "card-1" } }],
};

describe("Puck - component overlay", () => {
  afterEach(() => {
    cleanup();
    mockDraggingId = null;
  });

  const setup = async () => {
    const { container } = render(
      <Puck
        config={config}
        data={data}
        ui={{ itemSelector: { index: 0, zone: "root:default-zone" } }}
        iframe={{ enabled: false }}
      />
    );
    await settle();

    return {
      card: container.querySelector('[data-puck-component="card-1"]')!,
      getOverlay: () => document.querySelector("[data-puck-overlay]"),
    };
  };

  it("hides during a drag, and returns when the drag ends", async () => {
    const { getOverlay } = await setup();
    expect(getOverlay()).toBeInTheDocument();

    await setDragging("card-1");
    expect(getOverlay()).not.toBeInTheDocument();

    await setDragging(null);
    expect(getOverlay()).toBeInTheDocument();
  });

  it("returns when the hover changed during the drag", async () => {
    const { card, getOverlay } = await setup();

    await setDragging("card-1");

    fireEvent.mouseOver(card);
    await settle();
    expect(getOverlay()).not.toBeInTheDocument();

    await setDragging(null);
    expect(getOverlay()).toBeInTheDocument();
  });

  it("follows each drag when a component is dragged more than once", async () => {
    const { card, getOverlay } = await setup();

    for (let i = 0; i < 3; i++) {
      await setDragging("card-1");
      expect(getOverlay()).not.toBeInTheDocument();

      fireEvent[i % 2 ? "mouseOut" : "mouseOver"](card);
      await settle();

      await setDragging(null);
      expect(getOverlay()).toBeInTheDocument();
    }
  });
});
