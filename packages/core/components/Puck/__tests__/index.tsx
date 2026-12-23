import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useEffect } from "react";
import { Config, Data, Plugin, Slot } from "../../../types";
import "@testing-library/jest-dom";
import {
  PUCK_STYLE_ID_ATTRIBUTE,
  PUCK_STYLE_IDS,
  PUCK_STYLE_SOURCE_ATTRIBUTE,
  PUCK_STYLE_SOURCE_VALUE,
  useInjectIframeCss,
} from "../../../lib/use-inject-css";
import { shouldMirrorStyleElement } from "../../AutoFrame";

jest.mock("../styles.module.css");
jest.mock("@dnd-kit/react");

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false, // default → desktop
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(), // ⬅️ legacy APIs some libs still call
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
    // Provider becomes a no-op wrapper
    DragDropProvider: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),

    // Hooks return dummy objects so destructuring works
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

type PuckInternal = {
  appStore: AppStoreApi;
};

const getInternal = () => {
  return (window as any).__PUCK_INTERNAL_DO_NOT_USE as PuckInternal;
};

import { Puck } from "../index";
import { AppStoreApi } from "../../../store";

describe("Puck", () => {
  const componentARender = jest.fn(() => null);
  const componentBRender = jest.fn(() => null);
  const rootRender = jest.fn(() => null);

  const config: Config<{}> = {
    root: {
      render: ({ children }) => {
        rootRender();
        return <div>Root{children}</div>;
      },
    },
    components: {
      componentA: {
        render: () => {
          componentARender();
          return <div>Component A</div>;
        },
      },
      componentB: {
        render: () => {
          componentBRender();
          return <div>Component A</div>;
        },
      },
    },
  };

  afterEach(() => {
    cleanup();
    rootRender.mockClear();
    componentARender.mockClear();
    componentBRender.mockClear();
    document
      .querySelectorAll(
        `[${PUCK_STYLE_SOURCE_ATTRIBUTE}="${PUCK_STYLE_SOURCE_VALUE}"]`
      )
      .forEach((el) => el.remove());
    document.querySelectorAll("[data-test-style]").forEach((el) => el.remove());
  });

  afterAll(() => {
    consoleErrorSpy.mockRestore();
  });

  // flush any queued state updates
  const flush = () => act(async () => {});

  it("root renders", async () => {
    render(<Puck config={config} data={{}} iframe={{ enabled: false }} />);

    await flush();

    expect(rootRender).toHaveBeenCalled();
    expect(screen.getByText("Root")).toBeInTheDocument();
  });

  it("should generate the correct state on mount", async () => {
    render(<Puck config={config} data={{}} iframe={{ enabled: false }} />);

    await flush();

    const { appStore } = getInternal();

    // instanceId is React's useId counter, which shifts whenever earlier-mounted UI adds a useId
    expect(appStore.getState()).toMatchSnapshot({
      instanceId: expect.any(String),
    });
  });

  it("creates a new store every time it is mounted", async () => {
    const { container } = render(
      <>
        <Puck config={config} data={{}} iframe={{ enabled: false }} />
        <Puck config={config} data={{}} iframe={{ enabled: false }} />
      </>
    );

    await flush();

    const ids = Array.from(container.querySelectorAll("div.Puck"))
      .map((el) => el.id)
      .filter(Boolean);

    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("mounts a custom action bar only when a component is selected", async () => {
    const mount = jest.fn();
    const unmount = jest.fn();
    const CustomActionBar = () => {
      useEffect(() => {
        mount();
        return () => {
          unmount();
        };
      }, []);
      return <div>Custom action bar</div>;
    };

    render(
      <Puck
        config={config}
        data={{ content: [{ type: "componentA", props: { id: "test" } }] }}
        overrides={{ actionBar: CustomActionBar }}
        iframe={{ enabled: false }}
      />
    );
    await flush();

    const component = screen.getByText("Component A");
    fireEvent.mouseOver(component);
    await flush();
    expect(document.querySelector("[data-puck-overlay]")).toBeInTheDocument();
    expect(mount).not.toHaveBeenCalled();

    fireEvent.click(component);
    await flush();
    expect(screen.getByText("Custom action bar")).toBeInTheDocument();
    expect(mount).toHaveBeenCalledTimes(1);

    fireEvent.mouseOut(component);
    await flush();
    expect(unmount).not.toHaveBeenCalled();

    fireEvent.click(document.querySelector("[data-puck-preview]")!);
    await flush();
    expect(screen.queryByText("Custom action bar")).not.toBeInTheDocument();
    expect(unmount).toHaveBeenCalledTimes(1);
  });

  it("applies min-content height to a plugin selected on mount", async () => {
    const previousMatchMedia = window.matchMedia;

    window.matchMedia = jest.fn((query: string) => ({
      ...previousMatchMedia(query),
      matches: true,
    }));

    const plugin: Plugin = {
      name: "custom",
      render: () => <div>Custom plugin</div>,
      mobilePanelHeight: "min-content",
    };

    try {
      render(
        <Puck
          config={config}
          data={{}}
          iframe={{ enabled: false }}
          plugins={[plugin]}
          ui={{ plugin: { current: "custom" } }}
        />
      );

      await flush();

      expect(screen.getByText("Custom plugin")).toBeInTheDocument();
      expect(screen.queryByTitle("maximize")).not.toBeInTheDocument();
    } finally {
      window.matchMedia = previousMatchMedia;
    }
  });

  it("should index slots on mount", async () => {
    render(
      <Puck
        config={{
          root: {
            fields: {
              content: { type: "slot" },
            },
          },
          components: {},
        }}
        data={{
          root: {
            props: {
              content: [],
            },
          },
        }}
        iframe={{ enabled: false }}
      />
    );

    await flush();

    const { appStore } = getInternal();

    expect(appStore.getState().state.indexes).toMatchInlineSnapshot(`
      {
        "nodes": {
          "root": {
            "data": {
              "props": {
                "content": [],
                "id": "root",
              },
              "type": "root",
            },
            "flatData": {
              "props": {
                "content": null,
                "id": "root",
              },
              "type": "root",
            },
            "parentId": null,
            "path": [],
            "zone": "",
          },
        },
        "zones": {
          "root:content": {
            "contentIds": [],
            "type": "slot",
          },
          "root:default-zone": {
            "contentIds": [],
            "type": "root",
          },
        },
      }
    `);
  });

  it("injects the default ui styles once per document", async () => {
    const { unmount } = render(
      <>
        <Puck config={config} data={{}} iframe={{ enabled: false }} />
        <Puck config={config} data={{}} iframe={{ enabled: false }} />
      </>
    );

    await flush();

    expect(
      document.head.querySelectorAll(
        `[${PUCK_STYLE_ID_ATTRIBUTE}="${PUCK_STYLE_IDS.uiDefault}"]`
      )
    ).toHaveLength(1);

    unmount();
    await flush();

    expect(
      document.head.querySelectorAll(
        `[${PUCK_STYLE_ID_ATTRIBUTE}="${PUCK_STYLE_IDS.uiDefault}"]`
      )
    ).toHaveLength(0);
  });

  describe("defaultProps on loaded data", () => {
    type Components = {
      Text: { text: string };
      Container: { items: Slot };
      Card: { content: Slot };
    };

    const config: Config<Components> = {
      components: {
        Text: {
          fields: { text: { type: "text" } },
          defaultProps: { text: "Default text" },
          render: ({ text }) => <p>{text}</p>,
        },
        Container: {
          fields: { items: { type: "slot" } },
          render: ({ items: Items }) => <Items />,
        },
        Card: {
          fields: { content: { type: "slot" } },
          defaultProps: {
            content: [{ type: "Text", props: { text: "Hi" } }],
          },
          render: ({ content: Content }) => <Content />,
        },
      },
    };

    const loadContent = async (content: Data["content"]) => {
      render(
        <Puck config={config} data={{ content }} iframe={{ enabled: false }} />
      );
      await flush();

      return getInternal().appStore.getState().state.data.content;
    };

    it("applies a default to a missing prop", async () => {
      const content = await loadContent([
        { type: "Text", props: { id: "text-1" } },
      ]);

      expect(content[0].props.text).toBe("Default text");
    });

    it("applies a default to a prop saved as undefined", async () => {
      const content = await loadContent([
        { type: "Text", props: { id: "text-1", text: undefined } },
      ]);

      expect(content[0].props.text).toBe("Default text");
    });

    it("keeps a prop that is null", async () => {
      const content = await loadContent([
        { type: "Text", props: { id: "text-1", text: null } },
      ]);

      expect(content[0].props.text).toBeNull();
    });

    it("keeps a saved value", async () => {
      const content = await loadContent([
        { type: "Text", props: { id: "text-1", text: "Saved text" } },
      ]);

      expect(content[0].props.text).toBe("Saved text");
    });

    it("applies a default to a component inside a slot", async () => {
      const content = await loadContent([
        {
          type: "Container",
          props: {
            id: "container-1",
            items: [{ type: "Text", props: { id: "text-1" } }],
          },
        },
      ]);

      expect(content[0].props.items[0].props.text).toBe("Default text");
    });

    it("keeps root defaults when the root has no saved props", async () => {
      const rootConfig: Config<Components, { title: string }> = {
        ...config,
        root: {
          fields: { title: { type: "text" } },
          defaultProps: { title: "Default title" },
          render: ({ children }) => <div>{children}</div>,
        },
      };

      render(
        <Puck
          config={rootConfig}
          data={{ content: [] }}
          iframe={{ enabled: false }}
        />
      );
      await flush();

      const { root } = getInternal().appStore.getState().state.data;

      expect(root.props?.title).toBe("Default title");
    });

    it("loads with an empty config", async () => {
      render(
        <Puck
          config={{} as Config}
          data={{ content: [] }}
          iframe={{ enabled: false }}
        >
          <div />
        </Puck>
      );
      await flush();

      expect(getInternal().appStore.getState().state.data.content).toEqual([]);
    });

    it("gives an id to a child inside a slot default", async () => {
      const content = await loadContent([
        { type: "Card", props: { id: "card-1" } },
      ]);

      expect(content[0].props.content[0].props.id).toBeDefined();
    });
  });

  it("marks puck-owned styles as non-mirrorable", () => {
    const hostStyle = document.createElement("style");
    hostStyle.textContent = ".external-sync-target { background: tomato; }";

    const puckStyle = document.createElement("style");
    puckStyle.textContent = ".puck-ui { color: black; }";
    puckStyle.setAttribute(
      PUCK_STYLE_SOURCE_ATTRIBUTE,
      PUCK_STYLE_SOURCE_VALUE
    );

    expect(shouldMirrorStyleElement(hostStyle)).toBe(true);
    expect(shouldMirrorStyleElement(puckStyle)).toBe(false);
  });

  it("injects iframe interaction styles into a target document", async () => {
    const targetDocument = document.implementation.createHTMLDocument("iframe");

    const InjectIframeStyles = () => {
      useInjectIframeCss(targetDocument);

      return null;
    };

    render(<InjectIframeStyles />);
    await flush();

    const interactionStyle = targetDocument.head.querySelector(
      `[${PUCK_STYLE_ID_ATTRIBUTE}="${PUCK_STYLE_IDS.iframeInteractions}"]`
    );

    expect(interactionStyle).not.toBeNull();
    expect(interactionStyle?.getAttribute(PUCK_STYLE_SOURCE_ATTRIBUTE)).toBe(
      PUCK_STYLE_SOURCE_VALUE
    );
  });

  it("exposes the preview mode on the canvas entry element", async () => {
    render(<Puck config={config} data={{}} iframe={{ enabled: false }} />);

    await flush();

    const entry = document.querySelector("[data-puck-entry]");

    expect(entry?.getAttribute("data-puck-preview-mode")).toBe("edit");

    const { appStore } = getInternal();

    act(() => {
      appStore
        .getState()
        .dispatch({ type: "setUi", ui: { previewMode: "interactive" } });
    });

    await flush();

    expect(entry?.getAttribute("data-puck-preview-mode")).toBe("interactive");
  });

  it("marks the canvas entry as non-translatable so browser translation can't break drag-and-drop", async () => {
    // Browser translators (e.g. Google Translate) wrap text nodes in <font>
    // elements, which desyncs React's fiber tree and throws removeChild /
    // insertBefore NotFoundErrors when a drag reconciles the DOM. translate="no"
    // (inherited) plus the legacy notranslate class opt the canvas subtree out.
    render(<Puck config={config} data={{}} iframe={{ enabled: false }} />);

    await flush();

    const entry = document.querySelector("[data-puck-entry]");

    expect(entry?.getAttribute("translate")).toBe("no");
    expect(entry?.classList.contains("notranslate")).toBe(true);
  });

  it("marks the editor chrome root as non-translatable so browser translation can't break chrome re-renders", async () => {
    // The whole editor UI is React-controlled; a translator rewriting its DOM
    // (wrapping text in <font>) desyncs React and crashes keyed-list re-renders
    // like Breadcrumbs (insertBefore NotFoundError). translate="no" is inherited,
    // so marking the root opts the entire chrome out in one place. See PUCK-569.
    const { container } = render(
      <Puck config={config} data={{}} iframe={{ enabled: false }} />
    );

    await flush();

    const root = container.querySelector("div.Puck");

    expect(root?.getAttribute("translate")).toBe("no");
    expect(root?.classList.contains("notranslate")).toBe(true);
  });
});
