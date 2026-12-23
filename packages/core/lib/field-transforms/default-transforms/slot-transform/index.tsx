import { ReactNode } from "react";
import { DropZoneProps } from "../../../../components/DropZone/types";
import { Content } from "../../../../types";
import { FieldTransforms } from "../../../../types/API/FieldTransforms";

export type SlotTransform = Required<Pick<FieldTransforms, "slot">>;

/**
 * Get the transform that converts slots field values to slot components.
 *
 * Note: The transform returned from this function creates a new slot component **every time** it's called,
 * which means it will re-mount the whole slot (and its children) wherever it's called.
 * Therefore, avoid calling it from within components or render functions without proper memoization.
 *
 * @param renderSlotEdit The render function that renders slot values in edit mode.
 * @param renderSlotRender The render function that renders slot values in read-only mode.
 * @returns The transforms object containing the slot transform to convert slot field values to slot components.
 */
export const getSlotTransform = (
  renderSlotEdit: (dzProps: DropZoneProps & { content: Content }) => ReactNode,
  renderSlotRender: (
    dzProps: DropZoneProps & { content: Content }
  ) => ReactNode = renderSlotEdit
): SlotTransform => ({
  slot: ({ value: content, propName, field, isReadOnly }) => {
    const render = isReadOnly ? renderSlotRender : renderSlotEdit;

    const Slot = (dzProps: DropZoneProps) =>
      render({
        allow: field?.type === "slot" ? field.allow : [],
        disallow: field?.type === "slot" ? field.disallow : [],
        ...dzProps,
        zone: propName,
        content,
      });

    return Slot;
  },
});
