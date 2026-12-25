import { useMemo } from "react";
import { useAppStore, useAppStoreApi } from "../store";
import { useMessage } from "./use-message";
import { ItemSelector } from "./data/get-item";
import { getInstanceLabel } from "./get-instance-label";

export type Breadcrumb = {
  label: string;
  selector: ItemSelector | null;
  zoneCompound?: string;
};

export const useBreadcrumbs = (renderCount?: number) => {
  const selectedId = useAppStore((s) => s.selectedItem?.props.id);
  const config = useAppStore((s) => s.config);
  const resolvedLabels = useAppStore((s) => s.labels.resolvedLabels);
  const path = useAppStore((s) => s.state.indexes.nodes[selectedId]?.path);
  const appStore = useAppStoreApi();

  const pageLabel = useMessage("label-page");
  const componentLabel = useMessage("label-component");

  return useMemo<Breadcrumb[]>(() => {
    const breadcrumbs =
      path?.map((zoneCompound) => {
        const [componentId] = zoneCompound.split(":");

        if (componentId === "root") {
          return {
            label:
              getInstanceLabel(
                { type: "root", id: "root" },
                config,
                resolvedLabels
              ) || pageLabel,
            selector: null,
          };
        }

        const node = appStore.getState().state.indexes.nodes[componentId];
        const parentId = node.path[node.path.length - 1];
        const contentIds =
          appStore.getState().state.indexes.zones[parentId]?.contentIds || [];
        const index = contentIds.indexOf(componentId);

        const label = node
          ? getInstanceLabel(
              { type: node.data.type, id: componentId },
              config,
              resolvedLabels
            ) ?? node.data.type
          : componentLabel;

        return {
          label,
          selector: node
            ? {
                index,
                zone: node.path[node.path.length - 1],
              }
            : null,
        };
      }) || [];

    if (renderCount) {
      return breadcrumbs.slice(breadcrumbs.length - renderCount);
    }

    return breadcrumbs;
  }, [path, renderCount, pageLabel, componentLabel, config, resolvedLabels]);
};
