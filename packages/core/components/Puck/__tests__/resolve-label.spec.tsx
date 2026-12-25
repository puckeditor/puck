import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom";
import { PropsWithChildren } from "react";
import { ComponentData, Config, Data, RootData } from "../../../types";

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
Object.assign(global, { ResizeObserver });

import { Puck } from "../index";

const flush = () => act(async () => {});

afterEach(() => cleanup());

afterAll(() => {
  consoleErrorSpy.mockRestore();
});

const resolveLabel = async ({ props }: Omit<ComponentData, "type">) =>
  props.title ? `Resolved ${props.title}` : "";

const createConfig = (resolver?: typeof resolveLabel): Config => ({
  root: {
    label: "Static root",
    resolveLabel: resolver
      ? async (data: RootData) => `Resolved ${data.props?.title}`
      : undefined,
    render: ({ children }: PropsWithChildren) => <div>{children}</div>,
  },
  components: {
    Section: {
      label: "Static section",
      fields: { title: { type: "text" }, items: { type: "slot" } },
      resolveLabel: resolver,
      render: ({ items: Items }) => <Items />,
    },
    Card: {
      label: "Static card",
      fields: { title: { type: "text" } },
      resolveLabel: resolver,
      render: ({ id }) => <div>canvas {id}</div>,
    },
  },
});

const data: Data = {
  root: { props: { title: "page" } },
  content: [
    {
      type: "Section",
      props: {
        id: "section",
        title: "section",
        items: [
          { type: "Card", props: { id: "card-1", title: "one" } },
          { type: "Card", props: { id: "card-2", title: "" } },
        ],
      },
    },
  ],
};

const getText = (selector: string) =>
  Array.from(document.querySelectorAll(selector)).map((el) => el.textContent);

// All the places that present a component instance
const getLabels = () => ({
  outline: getText(".Layer-name"),
  sidebarBreadcrumbs: getText(".Sidebar--right .Breadcrumbs-breadcrumbLabel"),
  sidebarTitle: getText(".Sidebar--right .SidebarSection-heading"),
  pluginBreadcrumbs: getText(".FieldsPlugin .Breadcrumbs-breadcrumbLabel"),
  pluginHeader: getText(".FieldsPlugin-header"),
  actionBar: getText("[data-puck-overlay] .ActionBar-label"),
});

const renderPuck = async (config: Config, onChange?: (data: Data) => void) => {
  const getElement = (nextConfig: Config) => (
    <Puck
      config={nextConfig}
      data={data}
      onChange={onChange}
      iframe={{ enabled: false }}
      ui={{ itemExpanded: { section: true } }}
    />
  );
  const { rerender } = render(getElement(config));
  await flush();

  return {
    setConfig: async (nextConfig: Config) => {
      rerender(getElement(nextConfig));
      await flush();
    },
  };
};

const select = async (id: string) => {
  fireEvent.click(screen.getByText(`canvas ${id}`));
  await flush();
};

describe("resolveLabel", () => {
  it("labels each instance in the outline, breadcrumbs, titles and action bar", async () => {
    await renderPuck(createConfig(resolveLabel));
    await select("card-1");

    expect(getLabels()).toEqual({
      // card-2 resolves to an empty label, so it uses the static one
      outline: ["Resolved section", "Resolved one", "Static card"],
      sidebarBreadcrumbs: ["Resolved section"],
      sidebarTitle: ["Resolved one"],
      pluginBreadcrumbs: ["Resolved page", "Resolved section"],
      pluginHeader: ["Resolved pageResolved sectionResolved one"],
      actionBar: ["Resolved one"],
    });
  });

  it("uses the static label when no label is resolved", async () => {
    await renderPuck(createConfig(resolveLabel));
    await select("card-2");

    const labels = getLabels();

    expect(labels.sidebarTitle).toEqual(["Static card"]);
    expect(labels.actionBar).toEqual(["Static card"]);
  });

  it("uses the static labels when resolveLabel isn't defined", async () => {
    await renderPuck(createConfig());
    await select("card-1");

    expect(getLabels()).toEqual({
      outline: ["Static section", "Static card", "Static card"],
      sidebarBreadcrumbs: ["Static section"],
      sidebarTitle: ["Static card"],
      pluginBreadcrumbs: ["Static root", "Static section"],
      pluginHeader: ["Static rootStatic sectionStatic card"],
      actionBar: ["Static card"],
    });
  });

  it("titles the sidebar with the root label when nothing is selected", async () => {
    await renderPuck(createConfig(resolveLabel));

    expect(getLabels().sidebarTitle).toEqual(["Resolved page"]);
  });

  it("updates every label when the data changes", async () => {
    await renderPuck(createConfig(resolveLabel));
    await select("card-1");

    fireEvent.change(screen.getAllByDisplayValue("one")[0], {
      target: { value: "two" },
    });

    await waitFor(() =>
      expect(getLabels()).toMatchObject({
        outline: ["Resolved section", "Resolved two", "Static card"],
        sidebarTitle: ["Resolved two"],
        actionBar: ["Resolved two"],
      })
    );
  });

  it("updates every label when the config changes", async () => {
    const { setConfig } = await renderPuck(createConfig(resolveLabel));
    await select("card-1");

    await setConfig(createConfig(async ({ props }) => `New ${props.title}`));

    expect(getLabels()).toMatchObject({
      outline: ["New section", "New one", "New "],
      sidebarBreadcrumbs: ["New section"],
      sidebarTitle: ["New one"],
      actionBar: ["New one"],
    });

    await setConfig(createConfig());

    expect(getLabels()).toMatchObject({
      outline: ["Static section", "Static card", "Static card"],
      sidebarBreadcrumbs: ["Static section"],
      sidebarTitle: ["Static card"],
      actionBar: ["Static card"],
    });
  });

  it("doesn't persist the label to the data", async () => {
    const onChange = jest.fn();
    await renderPuck(createConfig(resolveLabel), onChange);
    await select("card-1");

    expect(getLabels().actionBar).toEqual(["Resolved one"]);

    fireEvent.change(screen.getAllByDisplayValue("one")[0], {
      target: { value: "two" },
    });
    await waitFor(() =>
      expect(getLabels().actionBar).toEqual(["Resolved two"])
    );

    expect(onChange).toHaveBeenCalled();
    onChange.mock.calls.forEach(([changedData]) =>
      expect(JSON.stringify(changedData)).not.toContain("Resolved")
    );
  });
});
