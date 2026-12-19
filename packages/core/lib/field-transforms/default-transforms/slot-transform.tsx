import * as React from "react";
import type { ReactNode } from "react";
import { DropZoneProps } from "../../../components/DropZone/types";
import { Content } from "../../../types";
import { FieldTransforms } from "../../../types/API/FieldTransforms";

/** EXPERIMENT: per component instance, one stable slot component per slot, reading the latest content */
export type SlotCache = Record<
  string,
  {
    Slot: (dzProps: DropZoneProps) => ReactNode;
    content: Content;
    draw: (dzProps: DropZoneProps, content: Content) => ReactNode;
    /** The content the listeners were last told about */
    told: Content;
    listeners: Set<() => void>;
    subscribe: (listener: () => void) => () => void;
  }
>;

// Not in Server Components (`react-server` has no `useSyncExternalStore`): they render once, so a slot
// can't miss an update there. On the client the slot follows its own content, so it shows the new
// children even if the component that renders it skipped rendering it (a `memo` child that got the slot)
const useSyncExternalStore: typeof React.useSyncExternalStore | undefined =
  (React as any).useSyncExternalStore;

function useSlotContent(entry: SlotCache[string]) {
  if (useSyncExternalStore) {
    useSyncExternalStore(
      entry.subscribe,
      () => entry.content,
      () => entry.content
    );
  }
}

export const getSlotTransform = (
  renderSlotEdit: (dzProps: DropZoneProps & { content: Content }) => ReactNode,
  renderSlotRender: (
    dzProps: DropZoneProps & { content: Content }
  ) => ReactNode = renderSlotEdit,
  cache?: SlotCache
): FieldTransforms => ({
  slot: ({ value: content, propName, field, isReadOnly }) => {
    const render = isReadOnly ? renderSlotRender : renderSlotEdit;

    const draw = (dzProps: DropZoneProps, slotContent: Content) =>
      render({
        allow: field?.type === "slot" ? field.allow : [],
        disallow: field?.type === "slot" ? field.disallow : [],
        ...dzProps,
        zone: propName,
        content: slotContent,
      });

    if (!cache) {
      const Slot = (dzProps: DropZoneProps) => draw(dzProps, content);

      return Slot;
    }

    let entry = cache[propName];

    if (!entry) {
      const created = {
        content,
        told: content,
        listeners: new Set<() => void>(),
      } as SlotCache[string];
      created.subscribe = (listener) => {
        created.listeners.add(listener);

        return () => {
          created.listeners.delete(listener);
        };
      };
      created.Slot = (dzProps: DropZoneProps) => {
        useSlotContent(created);

        return created.draw(dzProps, created.content);
      };
      entry = cache[propName] = created;
    }

    entry.content = content;
    entry.draw = draw;

    return entry.Slot;
  },
});
