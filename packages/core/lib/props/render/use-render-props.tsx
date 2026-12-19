// This file should avoid importing any non RSC friendly code (state, effects, context, etc.), as it is used in both RSC and CSR contexts.
import * as React from "react";
import { ReactNode, useMemo } from "react";

import {
  ComponentData,
  Config,
  Content,
  RootData,
  FieldTransforms,
} from "../../../types";
import { DropZoneProps } from "../../../components/DropZone/types";

import { useFieldTransforms } from "../../field-transforms/use-field-transforms";
import {
  getSlotTransform,
  SlotCache,
} from "../../field-transforms/default-transforms/slot-transform";
import { useRichtextProps } from "../../../components/RichTextEditor/lib/use-richtext-props";

const EMPTY_FIELD_CONFIG = {} as const;

// Not in Server Components (no effects there, and nothing to tell: they render once)
const useCommitEffect: typeof React.useLayoutEffect | undefined =
  (React as any).useLayoutEffect;

/** After this component renders: tell the slots whose content changed (those that rendered with it were already up to date) */
function useTellSlots(cache: SlotCache) {
  if (useCommitEffect) {
    useCommitEffect(() => {
      for (const key in cache) {
        const entry = cache[key];

        if (entry.told === entry.content) continue;

        entry.told = entry.content;
        entry.listeners.forEach((listener) => listener());
      }
    });
  }
}

/**
 * Returns the transformed props for a component to use in rendered pages, applying all relevant field transforms (slots, richtext, etc.).
 *
 * EXPERIMENT: keeps a per-instance `SlotCache` so a slot is the same component for the life of the component
 * instance, preventing a change to a node's own props from remounting its slots.
 *
 * @param config The Puck config used to build the item.
 * @param component The component or root data to resolve props for as it comes from the JSON data.
 * @param renderSlot A function that converts slot props to a ReactNode.
 * @param fieldTransforms User or additional field transforms to apply while rendering the final page props.
 * @returns The props for the item, with slot props converted to ReactNodes and any field transforms applied.
 */
function useRenderProps<
  T extends ComponentData | RootData,
  UserConfig extends Config
>(
  config: UserConfig,
  component: T,
  renderSlot: (dzProps: DropZoneProps & { content: Content }) => ReactNode,
  fieldTransforms?: FieldTransforms
): T["props"] {
  const cache = useMemo<SlotCache>(() => ({}), []);

  // Apply all transforms
  const transformedProps: T["props"] = useFieldTransforms(
    config,
    component as ComponentData,
    {
      ...getSlotTransform(renderSlot, renderSlot, cache),
      ...fieldTransforms,
    },
    undefined,
    true
  );

  useTellSlots(cache);

  const isRoot = !("type" in component) || component.type === "root";

  const componentFields = isRoot
    ? config.root?.fields
    : config.components[component.type]?.fields || EMPTY_FIELD_CONFIG;

  // Convert richtext fields to ReactNodes
  const richtextProps = useRichtextProps(
    componentFields,
    transformedProps,
    fieldTransforms
  );

  // Merge the transformed props with the richtext props and return
  return { ...transformedProps, ...richtextProps };
}

export default useRenderProps;
