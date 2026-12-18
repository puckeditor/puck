import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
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
    useDroppable: () => ({
      ref: () => undefined,
      setNodeRef: () => undefined,
      isOver: false,
    }),
    useDraggable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => undefined,
      isDragging: false,
    }),
  };
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }),
});

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(global as any).ResizeObserver = ResizeObserver;

const originalConsoleError = console.error;
jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
  if (
    args.some((arg) => String(arg).includes("Could not parse CSS stylesheet"))
  ) {
    return;
  }
  originalConsoleError(...(args as Parameters<typeof console.error>));
});
jest.spyOn(console, "warn").mockImplementation(() => {});

import { Puck } from "../index";

const flush = () => act(async () => {});

/**
 * A parent with a slot holds a child that reads a nested object prop and has
 * a slot of its own, which holds a grandchild.
 */
const makeData = (parentReadOnly?: Record<string, boolean>): Data => ({
  root: { props: {} },
  content: [
    {
      type: "Parent",
      props: {
        id: "parent-1",
        content: [
          {
            type: "Child",
            props: {
              id: "child-1",
              item: { label: "hello" },
              tags: ["a", "b"],
              inner: [
                {
                  type: "Grandchild",
                  props: { id: "grandchild-1", text: "nested" },
                },
              ],
            },
          },
        ],
      },
      ...(parentReadOnly ? { readOnly: parentReadOnly } : {}),
    },
  ],
});

const makeConfig = (
  resolveParent?: Config["components"][string]["resolveData"]
): Config => ({
  components: {
    Parent: {
      fields: { content: { type: "slot" } },
      ...(resolveParent ? { resolveData: resolveParent } : {}),
      render: ({ content: Content }: any) => (
        <section data-testid="parent">
          <Content />
        </section>
      ),
    },
    Child: {
      fields: {
        item: { type: "object", objectFields: { label: { type: "text" } } },
        tags: { type: "array", arrayFields: { value: { type: "text" } } },
        inner: { type: "slot" },
      },
      // Reads nested props without optional chaining, like the issue's repro:
      // flattened props make this throw.
      render: ({ item, tags, inner: Inner }: any) => (
        <div data-testid="child">
          <p data-testid="child-label">{item.label}</p>
          <p data-testid="child-tags">{tags.join(",")}</p>
          <Inner />
        </div>
      ),
    },
    Grandchild: {
      fields: { text: { type: "text" } },
      render: ({ text }: any) => <span data-testid="grandchild">{text}</span>,
    },
  },
});

const expectChildIntact = () => {
  expect(screen.getByTestId("child-label")).toHaveTextContent("hello");
  expect(screen.getByTestId("child-tags")).toHaveTextContent("a,b");
  expect(screen.getByTestId("grandchild")).toHaveTextContent("nested");
};

describe("Puck - slot children while the slot is read-only (#1896)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders children with their nested props and slot content while the parent resolves", async () => {
    let finishResolve: () => void = () => {};
    const resolveStarted = jest.fn();

    const config = makeConfig(async (data) => {
      resolveStarted();
      await new Promise<void>((resolve) => {
        finishResolve = resolve;
      });
      return data;
    });

    render(
      <Puck config={config} data={makeData()} iframe={{ enabled: false }} />
    );
    await flush();

    // Puck only marks a component as loading once resolveData has been
    // pending for 50ms. Wait past that, so the slot renders read-only.
    await waitFor(() => expect(resolveStarted).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    await waitFor(() => {
      expect(screen.getByTestId("child")).toBeInTheDocument();
    });
    expectChildIntact();

    // And still intact once the parent finishes resolving.
    await act(async () => finishResolve());
    await flush();
    expectChildIntact();
  });

  it("renders children with their nested props and slot content when the slot is readOnly", async () => {
    render(
      <Puck
        config={makeConfig()}
        data={makeData({ content: true })}
        iframe={{ enabled: false }}
      />
    );
    await flush();

    await waitFor(() => {
      expect(screen.getByTestId("child")).toBeInTheDocument();
    });
    expectChildIntact();
  });
});
