import { ReactNode } from "react";
import { Field, FieldProps } from "../Fields";
import { ItemSelector } from "../../lib/data/get-item";
import { ExtractField, UserGenerics } from "../Utils";
import { Config } from "../Config";
import { RenderFunc } from "../Internal";

// All direct render methods, excluding fields
export const overrideKeys = [
  "header",
  "headerActions",
  "fields",
  "fieldLabel",
  "drawer",
  "drawerItem",
  "drawerSearch",
  "componentOverlay",
  "outline",
  "puck",
  "preview",
] as const;

export type OverrideKey = (typeof overrideKeys)[number];

type OverridesGeneric<Shape extends { [key in OverrideKey]: any }> = Shape;

export type Overrides<UserConfig extends Config = Config> = OverridesGeneric<{
  fieldTypes: Partial<FieldRenderFunctions<UserConfig>>;
  header: RenderFunc<{ actions: ReactNode; children: ReactNode }>;
  actionBar: RenderFunc<{
    label?: string;
    children: ReactNode;
    parentAction: ReactNode;
    dragHandle?: ReactNode;
    dragHandleRef?: (element: Element | null) => void;
  }>;
  headerActions: RenderFunc<{ children: ReactNode }>;
  preview: RenderFunc;
  fields: RenderFunc<{
    children: ReactNode;
    isLoading: boolean;
    itemSelector?: ItemSelector | null;
    fields: Partial<Record<string, ReactNode>>;
  }>;
  fieldLabel: RenderFunc<{
    children?: ReactNode;
    icon?: ReactNode;
    endIcon?: ReactNode;
    label: string;
    el?: "label" | "div";
    readOnly?: boolean;
    className?: string;
  }>;
  components: RenderFunc<{ children: ReactNode }>; // DEPRECATED
  componentItem: RenderFunc<{ children: ReactNode; name: string }>; // DEPRECATED
  drawer: RenderFunc<{ children: ReactNode }>;
  drawerItem: RenderFunc<{ children: ReactNode; name: string }>;
  /** Set to `null` to hide the drawer search. */
  drawerSearch: RenderFunc<{ children: ReactNode }> | null;
  iframe: RenderFunc<{ children: ReactNode; document?: Document }>;
  outline: RenderFunc;
  componentOverlay: RenderFunc<{
    children: ReactNode;
    hover: boolean;
    isSelected: boolean;
    componentId: string;
    componentType: string;
  }>;
  puck: RenderFunc;
}>;

export type FieldRenderFunctions<
  UserConfig extends Config = Config,
  G extends UserGenerics<UserConfig> = UserGenerics<UserConfig>,
  UserField extends { type: string } = Field | G["UserField"]
> = {
  /**
   * The React component used to render this field type.
   *
   * Set to `null` to not render anything for the field type.
   */
  [Type in UserField["type"]]: React.FunctionComponent<
    FieldProps<ExtractField<UserField, Type>, any> & {
      children: ReactNode;
      name: string;
    }
  > | null;
};
