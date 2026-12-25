import { act, renderHook } from "@testing-library/react";
import { useRegisterLabelsSlice } from "../labels";
import { createAppStore, defaultAppState } from "../../";
import { walkAppState } from "../../../lib/data/walk-app-state";
import { makeStatePublic } from "../../../lib/data/make-state-public";
import { ComponentConfig, ComponentData, Config } from "../../../types";

const createStore = (config: Config, content: ComponentData[]) =>
  createAppStore({
    config,
    metadata: { global: true },
    state: walkAppState(
      { ...defaultAppState, data: { root: { props: {} }, content } },
      config
    ),
  });

const flush = () => act(async () => {});

const setup = async (config: Config, content: ComponentData[]) => {
  const appStore = createStore(config, content);

  renderHook(() => useRegisterLabelsSlice(appStore));
  await flush();

  const replace = async (props: ComponentData["props"]) => {
    act(() =>
      appStore.getState().dispatch({
        type: "replace",
        destinationIndex: 0,
        destinationZone: "root:default-zone",
        data: { type: "Heading", props },
      })
    );
    await flush();
  };

  return {
    appStore,
    replace,
    getLabels: () => appStore.getState().labels.resolvedLabels,
  };
};

const heading = (id: string, title: string): ComponentData => ({
  type: "Heading",
  props: { id, title },
});

const createDeferredResolver = () => {
  const calls: { title: string; resolve: (label: string) => void }[] = [];

  const resolveLabel = ({ props }: Omit<ComponentData, "type">) =>
    new Promise<string>((resolve) => {
      calls.push({ title: props.title, resolve });
    });

  return { calls, resolveLabel };
};

describe("labels slice", () => {
  it("resolves a label for each instance without changing the state", async () => {
    const config: Config = {
      components: {
        Heading: {
          resolveLabel: async ({ props }) => `Heading: ${props.title}`,
          render: () => <div />,
        },
        Other: { label: "Other", render: () => <div /> },
      },
    };
    const appStore = createStore(config, [
      heading("a", "A"),
      heading("b", "B"),
      { type: "Other", props: { id: "c" } },
    ]);
    const stateBefore = appStore.getState().state;
    const jsonBefore = JSON.stringify(stateBefore);

    renderHook(() => useRegisterLabelsSlice(appStore));
    await flush();

    expect(appStore.getState().labels.resolvedLabels).toEqual({
      a: "Heading: A",
      b: "Heading: B",
    });
    expect(appStore.getState().state).toBe(stateBefore);
    expect(JSON.stringify(appStore.getState().state)).toBe(jsonBefore);
  });

  it("provides the same params as the other resolvers", async () => {
    const resolveLabel = jest.fn(
      ({ props }: Omit<ComponentData, "type">) => `Heading: ${props.title}`
    );
    const { appStore, replace } = await setup(
      {
        components: {
          Heading: {
            label: "Static",
            metadata: { local: true },
            resolveLabel,
            render: () => <div />,
          },
        },
      },
      [heading("a", "A")]
    );

    expect(resolveLabel).toHaveBeenCalledTimes(1);
    expect(resolveLabel).toHaveBeenLastCalledWith(heading("a", "A"), {
      changed: { id: true, title: true },
      label: "Static",
      lastLabel: null,
      lastData: null,
      metadata: { global: true, local: true },
      appState: makeStatePublic(appStore.getState().state),
      parent: { type: "root", props: { id: "root" } },
    });

    await replace({ id: "a", title: "B" });

    expect(resolveLabel).toHaveBeenCalledTimes(2);
    expect(resolveLabel).toHaveBeenLastCalledWith(
      heading("a", "B"),
      expect.objectContaining({
        changed: { id: false, title: true },
        lastLabel: "Heading: A",
        lastData: heading("a", "A"),
      })
    );
  });

  it("only re-runs for the instances that changed", async () => {
    const resolveLabel = jest.fn(
      ({ props }: Omit<ComponentData, "type">) => `${props.title}`
    );
    const { replace, getLabels } = await setup(
      { components: { Heading: { resolveLabel, render: () => <div /> } } },
      [heading("a", "A"), heading("b", "B")]
    );
    resolveLabel.mockClear();

    await replace({ id: "a", title: "A2" });

    expect(resolveLabel).toHaveBeenCalledTimes(1);
    expect(getLabels()).toEqual({ a: "A2", b: "B" });
  });

  it("re-runs when a prop is removed", async () => {
    const { replace, getLabels } = await setup(
      {
        components: {
          Heading: {
            resolveLabel: ({ props }) => props.title ?? "Untitled",
            render: () => <div />,
          },
        },
      },
      [heading("a", "A")]
    );

    await replace({ id: "a" });

    expect(getLabels()).toEqual({ a: "Untitled" });
  });

  it("re-runs when an instance moves to another parent", async () => {
    const { appStore, getLabels } = await setup(
      {
        components: {
          Grid: {
            fields: { items: { type: "slot" } },
            render: () => <div />,
          },
          Heading: {
            resolveLabel: (_, { parent }) => `In ${parent?.type}`,
            render: () => <div />,
          },
        },
      },
      [heading("a", "A"), { type: "Grid", props: { id: "grid", items: [] } }]
    );

    expect(getLabels()).toEqual({ a: "In root" });

    act(() =>
      appStore.getState().dispatch({
        type: "move",
        sourceIndex: 0,
        sourceZone: "root:default-zone",
        destinationIndex: 0,
        destinationZone: "grid:items",
      })
    );
    await flush();

    expect(getLabels()).toEqual({ a: "In Grid" });
  });

  it("ignores a slow run that finishes after a newer one", async () => {
    const { calls, resolveLabel } = createDeferredResolver();
    const { replace, getLabels } = await setup(
      { components: { Heading: { resolveLabel, render: () => <div /> } } },
      [heading("a", "old")]
    );
    await replace({ id: "a", title: "new" });

    expect(calls.map(({ title }) => title)).toEqual(["old", "new"]);

    calls[1].resolve("new");
    await flush();
    calls[0].resolve("old");
    await flush();

    expect(getLabels()).toEqual({ a: "new" });
  });

  it("keeps the right label when data is reverted during a run", async () => {
    const { calls, resolveLabel } = createDeferredResolver();
    const { replace, getLabels } = await setup(
      { components: { Heading: { resolveLabel, render: () => <div /> } } },
      [heading("a", "A")]
    );
    calls[0].resolve("A");
    await flush();

    await replace({ id: "a", title: "B" });
    await replace({ id: "a", title: "A" });

    calls.slice(1).forEach(({ title, resolve }) => resolve(title));
    await flush();

    expect(getLabels()).toEqual({ a: "A" });
  });

  it("re-runs from scratch when the config changes", async () => {
    const createConfig = (prefix: string): Config => ({
      components: {
        Heading: {
          resolveLabel: ({ props }, { changed, lastLabel }) =>
            !changed.title && lastLabel
              ? lastLabel
              : `${prefix}: ${props.title}`,
          render: () => <div />,
        },
      },
    });
    const { appStore, getLabels } = await setup(createConfig("Heading"), [
      heading("a", "A"),
    ]);

    act(() => appStore.setState({ config: createConfig("Título") }));
    await flush();

    expect(getLabels()).toEqual({ a: "Título: A" });
  });

  it("reports resolver errors, then clears the label and loading state", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const error = new Error("Nope");

    const { appStore, replace, getLabels } = await setup(
      {
        components: {
          Heading: {
            resolveLabel: ({ props }) => {
              if (props.title === "bad") throw error;

              return props.title;
            },
            render: () => <div />,
          },
        },
      },
      [heading("a", "good")]
    );

    await replace({ id: "a", title: "bad" });

    expect(consoleError).toHaveBeenCalledWith(expect.any(String), error);
    expect(getLabels().a).toBeUndefined();
    expect(appStore.getState().componentState.a.loadingCount).toBe(0);

    consoleError.mockRestore();
  });

  it("recovers from a failed run when the data next changes", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let offline = true;

    const { replace, getLabels } = await setup(
      {
        components: {
          Heading: {
            // Only fetches when the title changes, as recommended in the docs
            resolveLabel: async ({ props }, { changed, lastLabel }) => {
              if (!changed.title) return lastLabel;
              if (offline) throw new Error("Offline");

              return `Fetched ${props.title}`;
            },
            render: () => <div />,
          },
        },
      },
      [heading("a", "A")]
    );

    expect(getLabels().a).toBeUndefined();

    offline = false;
    await replace({ id: "a", title: "A", align: "left" });

    expect(getLabels()).toEqual({ a: "Fetched A" });

    // Reverting to data that resolved before the failure
    offline = true;
    await replace({ id: "a", title: "B", align: "left" });
    expect(getLabels().a).toBeUndefined();

    offline = false;
    await replace({ id: "a", title: "A", align: "left" });
    expect(getLabels()).toEqual({ a: "Fetched A" });

    consoleError.mockRestore();
  });

  it("doesn't reuse the last label when the component type changes", async () => {
    const createResolver =
      (prefix: string): ComponentConfig["resolveLabel"] =>
      ({ props }, { changed, lastLabel }) =>
        changed.title ? `${prefix} ${props.title}` : lastLabel;

    const { appStore, getLabels } = await setup(
      {
        components: {
          Heading: {
            resolveLabel: createResolver("Heading"),
            render: () => <div />,
          },
          Text: { resolveLabel: createResolver("Text"), render: () => <div /> },
        },
      },
      [heading("a", "A")]
    );

    expect(getLabels()).toEqual({ a: "Heading A" });

    act(() =>
      appStore.getState().dispatch({
        type: "setData",
        data: { content: [{ type: "Text", props: { id: "a", title: "A" } }] },
      })
    );
    await flush();

    expect(getLabels()).toEqual({ a: "Text A" });
  });

  it("tolerates undefined component configs", async () => {
    const components: Record<string, ComponentConfig | undefined> = {
      Disabled: undefined,
      Heading: {
        resolveLabel: ({ props }) => props.title,
        render: () => <div />,
      },
    };

    const { getLabels } = await setup(
      { components: components as Config["components"] },
      [heading("a", "A")]
    );

    expect(getLabels()).toEqual({ a: "A" });
  });
});
