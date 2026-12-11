import { DropZoneEditPure } from "../../../../components/DropZone";
import { ContextSlotRender } from "../../../../components/SlotRender";
import { SlotComponent, SlotField } from "../../../../types";

import { getSlotTransform, SlotTransform } from "./index";

/**
 * Get the transform that converts slots field values to slot components in the editor.
 *
 * Note: This function creates a cache for slots components to avoid unnecessary remounts.
 * Call it once, and reuse the returned transform to ensure slot components are properly cached.
 *
 * @param componentId The id of the component for which the editor slot transform is being created.
 * @returns The transforms object containing the slot transform to convert slot field values to slot components.
 */
export const getEditorSlotTransform = (componentId: string): SlotTransform => {
  const { slot: getSlotComponent } = getSlotTransform(
    DropZoneEditPure,
    ({ zone }) => <ContextSlotRender componentId={componentId} zone={zone} />
  );

  // Cache slot components by their field config, prop path, and mode (edit or read-only)
  // to avoid unnecessary remounts.
  const slotsByField = new WeakMap<
    SlotField,
    Map<string, { edit?: SlotComponent; readOnly?: SlotComponent }>
  >();

  return {
    slot: (params) => {
      const { field, propPath, isReadOnly } = params;

      // Check if there're cached slots for this field config
      // If not, create a new cache for this field config.
      let slots = slotsByField.get(field);
      if (!slots) {
        slots = new Map();
        slotsByField.set(field, slots);
      }

      // Check if there're cached slot components for this prop path within the field config.
      // If not, create a new cache for this prop path.
      let components = slots.get(propPath);
      if (!components) {
        components = {};
        slots.set(propPath, components);
      }

      const mode = isReadOnly ? "readOnly" : "edit";

      // Check if there's a cached slot component for the current mode.
      // If not, create one.
      if (!components[mode]) {
        // Pass an empty array as the slot content (value).
        // The editor reads slot content from the store by path in the editor, so this is safe
        components[mode] = getSlotComponent({ ...params, value: [] });
      }

      // Cache the slot component
      return components[mode];
    },
  };
};
