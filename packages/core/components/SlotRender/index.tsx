"use client";

import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../../store";
import { SlotRenderPure } from "./server";
export * from "./server";

export const ContextSlotRender = ({
  componentId,
  zone,
}: {
  componentId: string;
  zone: string;
}) => {
  const config = useAppStore((s) => s.config);
  const metadata = useAppStore((s) => s.metadata);
  const slotContent = useAppStore(
    useShallow((s) => {
      const indexes = s.state.indexes;

      const contentIds =
        indexes.zones[`${componentId}:${zone}`]?.contentIds ?? [];

      // Use the full data, not flatData: SlotRenderPure renders each child
      // as-is, so it needs nested props and its own slot content intact.
      return contentIds.map((contentId) => indexes.nodes[contentId].data);
    })
  );

  return (
    <SlotRenderPure
      content={slotContent}
      zone={zone}
      config={config}
      metadata={metadata}
    />
  );
};
