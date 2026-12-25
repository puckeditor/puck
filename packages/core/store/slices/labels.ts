import { useEffect } from "react";
import { deepEqual } from "fast-equals";
import { flattenData } from "../../lib/data/flatten-data";
import { makeStatePublic } from "../../lib/data/make-state-public";
import { getChanged } from "../../lib/get-changed";
import { ComponentData, Config } from "../../types";
import { AppStore, useAppStoreApi } from "../";

type LabelRun = {
  config: Config;
  data: ComponentData;
  parentId: string | null;
};

type Cache = Record<string, LabelRun & { label: string | undefined }>;

export type LabelsSlice = {
  /** The last completed run for each component instance, by id. */
  cache: Cache;
  /** The labels returned by `resolveLabel`, by component id ("root" for root). */
  resolvedLabels: Record<string, string | undefined>;
  /** Run `resolveLabel` for each instance that changed since its last run. */
  resolveLabels: () => Promise<void>;
};

export const createLabelsSlice = (
  set: (newState: Partial<AppStore>) => void,
  get: () => AppStore
): LabelsSlice => {
  // The latest run in progress for each component instance
  const pendingRuns = new Map<string, LabelRun>();

  const resolveLabelForItem = async (item: ComponentData) => {
    const { config, state, metadata, labels, setComponentLoading } = get();
    const id = item.props.id;

    const componentConfig =
      item.type === "root" ? config.root : config.components[item.type];

    if (!componentConfig?.resolveLabel) return;

    const { nodes } = state.indexes;
    const parentId = nodes[id]?.parentId ?? null;
    const parent = parentId ? nodes[parentId]?.data ?? null : null;

    const run: LabelRun = { config, data: item, parentId };

    // Compare against the run in progress, if any, so a slow resolver isn't called again for
    // the same data, and is called again if the data is reverted before it finishes.
    const previousRun = pendingRuns.get(id) ?? labels.cache[id];

    if (
      previousRun &&
      previousRun.config === config &&
      previousRun.parentId === parentId &&
      deepEqual(previousRun.data, item)
    ) {
      return;
    }

    pendingRuns.set(id, run);

    // Labels resolved with another config or type are stale, so don't offer them for reuse
    const cached = labels.cache[id];
    const lastRun =
      cached?.config === config && cached.data.type === item.type
        ? cached
        : null;

    const clearLoading = setComponentLoading(id, true, 50);

    let label: string | undefined;
    let failed = false;

    try {
      label =
        (await componentConfig.resolveLabel(item, {
          changed: getChanged(item, lastRun?.data),
          label: componentConfig.label,
          lastLabel: lastRun?.label ?? null,
          lastData: lastRun?.data ?? null,
          metadata: { ...metadata, ...componentConfig.metadata },
          appState: makeStatePublic(state),
          parent,
        })) || undefined; // Treat empty labels as unresolved
    } catch (error) {
      failed = true;

      // A failing label shouldn't break the editor, so use the static label
      console.error(`Failed to resolve the label for "${id}"`, error);
    } finally {
      clearLoading();
    }

    // Abort if a newer run started during resolution
    if (pendingRuns.get(id) !== run) return;

    pendingRuns.delete(id);

    const latest = get().labels;
    const cache = { ...latest.cache };

    if (failed) {
      // Forget the last run, so the next one starts from scratch instead of reusing a missing label
      delete cache[id];
    } else {
      cache[id] = { ...run, label };
    }

    set({
      labels: {
        ...latest,
        cache,
        resolvedLabels:
          latest.resolvedLabels[id] === label
            ? latest.resolvedLabels
            : { ...latest.resolvedLabels, [id]: label },
      },
    });
  };

  return {
    cache: {},
    resolvedLabels: {},
    resolveLabels: async () => {
      const { state, config } = get();

      const hasResolver =
        !!config.root?.resolveLabel ||
        Object.values(config.components).some(
          (componentConfig) => !!componentConfig?.resolveLabel
        );

      // Don't walk the tree if there's nothing to resolve
      if (!hasResolver) return;

      await Promise.all(flattenData(state, config).map(resolveLabelForItem));
    },
  };
};

export const useRegisterLabelsSlice = (
  appStore: ReturnType<typeof useAppStoreApi>
) => {
  useEffect(() => {
    const resolveLabels = () => {
      appStore.getState().labels.resolveLabels();
    };

    resolveLabels();

    const unsubscribeData = appStore.subscribe(
      (s) => s.state.data,
      resolveLabels
    );

    const unsubscribeConfig = appStore.subscribe(
      (s) => s.config,
      resolveLabels
    );

    return () => {
      unsubscribeData();
      unsubscribeConfig();
    };
  }, [appStore]);
};
