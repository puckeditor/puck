import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Config, Overrides } from "../../../types";

jest.mock("../styles.module.css");
jest.mock("@dnd-kit/react");

// Default to desktop so the header (and its Publish button) renders.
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

const originalConsoleError = console.error;
const consoleErrorSpy = jest
  .spyOn(console, "error")
  .mockImplementation((...args: unknown[]) => {
    if (
      args.some((arg) => String(arg).includes("Could not parse CSS stylesheet"))
    ) {
      return;
    }

    originalConsoleError(...(args as Parameters<typeof console.error>));
  });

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

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(global as any).ResizeObserver = ResizeObserver;

import { Puck } from "../index";

// Flush any queued state updates.
const flush = () => act(async () => {});

const config = {
  root: { fields: { title: { type: "customField" } } },
  components: {},
} as unknown as Config;

const renderPuck = async (customField: (props: any) => React.ReactElement) => {
  render(
    <Puck
      config={config}
      data={{ root: { props: { title: "Heading" } } }}
      iframe={{ enabled: false }}
      overrides={
        { fieldTypes: { customField } } as unknown as Partial<Overrides>
      }
    />
  );

  await flush();
};

afterEach(() => {
  cleanup();
  consoleErrorSpy.mockClear();
});

afterAll(() => {
  consoleErrorSpy.mockRestore();
});

describe("Field types added with the fieldTypes override", () => {
  it("can render its children", async () => {
    await renderPuck(({ children, value }) => (
      <div data-testid="custom-field">
        {value}
        {children}
      </div>
    ));

    // The fields render in the desktop and in the mobile sidebar
    expect(screen.getAllByTestId("custom-field")[0]).toHaveTextContent(
      "Heading"
    );
  });
});
