import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Config, Data, Slot } from "../../../types";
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
import { createUsePuck } from "../../../lib/use-puck";
import { rootDroppableId } from "../../../lib/root-droppable-id";

const flush = () => act(async () => {});

describe("Puck fieldTransforms - edit canvas", () => {
  afterEach(() => {
    cleanup();
  });

  // Puck defaults to previewMode "edit", so this renders through EditorPage.
  // The edit canvas root must run user transforms just like the interactive
  // <Render> path does, otherwise flipping preview mode changes the root.
  it("applies a user field transform to root props in edit mode", async () => {
    const config: Config = {
      root: {
        fields: { title: { type: "text" } },
        render: ({ title }: any) => (
          <header data-testid="root-render">{title}</header>
        ),
      },
      components: {
        Text: {
          fields: { text: { type: "text" } },
          render: ({ text }: any) => <p>{text}</p>,
        },
      },
    };

    const data: Data = {
      root: { props: { title: "Root Title" } },
      content: [{ type: "Text", props: { id: "text-1", text: "Body" } }],
    };

    render(
      <Puck
        config={config}
        data={data}
        iframe={{ enabled: false }}
        fieldTransforms={{
          text: ({ value }: any) => <mark>{value}</mark>,
        }}
      />
    );
    await flush();

    await waitFor(() => {
      expect(screen.getByTestId("root-render")).toBeInTheDocument();
    });

    const rootRender = screen.getByTestId("root-render");
    // The transform wraps the value in <mark>, so a raw string means the root
    // was never transformed.
    expect(rootRender.querySelector("mark")).not.toBeNull();
    expect(rootRender).toHaveTextContent("Root Title");
  });

  it.each(["object", "array"] as const)(
    "keeps a nested %s slot mounted when editing a sibling field",
    async (kind) => {
      type Row = { title: string; slot: Slot };
      type Components = { Panel: { group: Row | Row[] }; Text: {} };
      type TestConfig = Config<Components>;
      const usePuck = createUsePuck<TestConfig>();
      const group = (title: string) => {
        const row: Row = {
          title,
          slot: [{ type: "Text", props: { id: "text-1" } }],
        };
        return kind === "array" ? [row] : row;
      };
      const fields = {
        title: { type: "text" as const },
        slot: { type: "slot" as const },
      };
      const config: TestConfig = {
        components: {
          Panel: {
            fields: {
              group:
                kind === "array"
                  ? { type: "array", arrayFields: fields }
                  : { type: "object", objectFields: fields },
            },
            render: ({ group }) => {
              const { title, slot: Slot } = Array.isArray(group)
                ? group[0]
                : group;
              return (
                <section>
                  <h2>{title}</h2>
                  <Slot />
                </section>
              );
            },
          },
          Text: { render: () => <p>Slot content</p> },
        },
      };
      function EditTitle() {
        const dispatch = usePuck((state) => state.dispatch);
        return (
          <button
            onClick={() =>
              dispatch({
                type: "replace",
                data: {
                  type: "Panel",
                  props: { id: "panel-1", group: group("Edited title") },
                },
                destinationIndex: 0,
                destinationZone: rootDroppableId,
              })
            }
          >
            Edit title
          </button>
        );
      }

      render(
        <Puck
          config={config}
          data={{
            content: [
              {
                type: "Panel",
                props: { id: "panel-1", group: group("Original title") },
              },
            ],
            root: {},
          }}
          iframe={{ enabled: false }}
        >
          <EditTitle />
          <Puck.Preview />
        </Puck>
      );
      const slotContent = await screen.findByText("Slot content");

      fireEvent.click(screen.getByText("Edit title"));
      expect(await screen.findByText("Edited title")).toBeInTheDocument();
      expect(screen.getByText("Slot content")).toBe(slotContent);
    }
  );
});

// puckeditor/puck#1560: metadata keys named like a component's fields
describe("Puck metadata - edit canvas", () => {
  afterEach(() => {
    cleanup();
  });

  const renderWithMetadata = async (metadata: Record<string, any>) => {
    const received: { metadata?: any; title?: any } = {};

    const config: Config = {
      components: {
        Header: {
          fields: {
            breadcrumb: { type: "slot" },
            title: { type: "text" },
          },
          defaultProps: { breadcrumb: [], title: "" },
          render: ({ breadcrumb: Breadcrumb, title, puck }: any) => {
            received.metadata = puck.metadata;
            received.title = title;

            return (
              <div data-testid="header">
                <span data-testid="title">{title}</span>
                <Breadcrumb />
              </div>
            );
          },
        },
      },
    };

    const data: Data = {
      root: { props: {} },
      content: [
        {
          type: "Header",
          props: { id: "header-1", breadcrumb: [], title: "Hello" },
        },
      ],
    };

    render(
      <Puck
        config={config}
        data={data}
        metadata={metadata}
        iframe={{ enabled: false }}
        fieldTransforms={{
          text: ({ value }: any) => <mark>{value}</mark>,
        }}
      />
    );
    await flush();

    await waitFor(() => {
      expect(screen.getByTestId("header")).toBeInTheDocument();
    });

    return received;
  };

  it("renders when a metadata key matches a slot field name", async () => {
    const metadata = { breadcrumb: "x" };
    const received = await renderWithMetadata(metadata);

    expect(received.metadata).toEqual(metadata);
  });

  it("renders when a nested metadata key matches a slot field name", async () => {
    const metadata = { page: { breadcrumb: {} } };
    const received = await renderWithMetadata(metadata);

    expect(received.metadata).toEqual(metadata);
  });

  it("does not transform metadata keys that match the component's fields", async () => {
    const metadata = { title: "meta", page: { title: "nested" } };
    const received = await renderWithMetadata(metadata);

    // Compare primitives: a transformed value is a React element, which
    // jest can't print in a diff
    expect(received.metadata.title).toBe("meta");
    expect(received.metadata.page.title).toBe("nested");
    // The component's own field is still transformed
    expect(screen.getByTestId("title").querySelector("mark")).not.toBeNull();
  });
});
