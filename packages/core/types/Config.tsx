import type { JSX, ReactNode, ElementType } from "react";

import { SlotProps } from "../components/DropZone/types";

import { ComponentData, ComponentMetadata, Data, RootData } from "./Data";
import { BaseField, Field, Fields } from "./Fields";
import { AsFieldProps, WithChildren, WithId, WithPuckProps } from "./Utils";
import { AppState } from "./AppState";
import { DefaultComponentProps, WithDefaultRootFieldProps } from "./Props";
import { Permissions } from "./API";
import {
  AssertHasValue,
  DeclaredUserField,
  FieldsExtension,
  LeftOrExactRight,
  RenderFunc,
  WithDeepSlots,
} from "./Internal";

export type SlotComponent = <ComponentType extends ElementType = "div">(
  props?: SlotProps<ComponentType>
) => ReactNode;

export type PuckComponent<Props> = (
  props: WithId<
    WithPuckProps<{
      [K in keyof Props]: WithDeepSlots<Props[K], SlotComponent>;
    }>
  >
) => JSX.Element;

export type ResolveDataTrigger =
  | "insert"
  | "replace"
  | "load"
  | "force"
  | "move";

type WithPartialProps<T, Props extends DefaultComponentProps> = Omit<
  T,
  "props"
> & {
  props?: Partial<Props>;
};

export interface ComponentConfigExtensions {}

/**
 * The root props a component's resolvers see in `appState`. They're `any` when
 * the config doesn't say what they are, so every plain `Config` agrees on them.
 */
type ResolverRootProps<RootProps extends DefaultComponentProps> =
  string extends keyof RootProps ? any : WithDefaultRootFieldProps<RootProps>;

type ComponentConfigInternal<
  RenderProps extends DefaultComponentProps,
  FieldProps extends DefaultComponentProps,
  DataShape = Omit<ComponentData<FieldProps>, "type">, // NB this doesn't include AllProps, so types will not contain deep slot types. To fix, we require a breaking change.
  UserField extends BaseField = {},
  RootProps extends DefaultComponentProps = any
> = {
  render: PuckComponent<RenderProps>;
  label?: string;
  defaultProps?: FieldProps;
  fields?: Fields<FieldProps, UserField>;
  renderFields?: RenderFunc<{
    fields: Partial<Record<keyof FieldProps, ReactNode>>;
  }>;
  permissions?: Partial<Permissions>;
  inline?: boolean;
  resolveFields?: (
    data: DataShape,
    params: {
      changed: Partial<Record<keyof FieldProps, boolean> & { id: string }>;
      fields: Fields<FieldProps>;
      lastFields: Fields<FieldProps>;
      lastData: DataShape | null;
      metadata: ComponentMetadata;
      appState: AppState<Data<DefaultComponents, RootProps>>;
      parent: ComponentData | null;
    }
  ) =>
    | Promise<Fields<FieldProps, DeclaredUserField<UserField>>>
    | Fields<FieldProps, DeclaredUserField<UserField>>;
  resolveData?: (
    data: DataShape,
    params: {
      changed: Partial<Record<keyof FieldProps, boolean> & { id: string }>;
      lastData: DataShape | null;
      metadata: ComponentMetadata;
      trigger: ResolveDataTrigger;
      parent: ComponentData | null;
      root: RootData;
    }
  ) =>
    | Promise<WithPartialProps<DataShape, FieldProps>>
    | WithPartialProps<DataShape, FieldProps>;
  resolvePermissions?: (
    data: DataShape,
    params: {
      changed: Partial<Record<keyof FieldProps, boolean> & { id: string }>;
      lastPermissions: Partial<Permissions>;
      permissions: Partial<Permissions>;
      appState: AppState<Data<DefaultComponents, RootProps>>;
      lastData: DataShape | null;
      parent: ComponentData | null;
    }
  ) => Promise<Partial<Permissions>> | Partial<Permissions>;
  metadata?: ComponentMetadata;
} & ComponentConfigExtensions;

// DEPRECATED - remove old generics in favour of Params
export type ComponentConfig<
  RenderPropsOrParams extends LeftOrExactRight<
    RenderPropsOrParams,
    DefaultComponentProps,
    ComponentConfigParams
  > = DefaultComponentProps,
  FieldProps extends DefaultComponentProps = RenderPropsOrParams extends {
    props: any;
  }
    ? RenderPropsOrParams["props"]
    : RenderPropsOrParams,
  DataShape = Omit<ComponentData<FieldProps>, "type"> // NB this doesn't include AllProps, so types will not contain deep slot types. To fix, we require a breaking change.
> = RenderPropsOrParams extends ComponentConfigParams<
  infer ParamsRenderProps,
  never
>
  ? ComponentConfigInternal<ParamsRenderProps, FieldProps, DataShape, {}>
  : RenderPropsOrParams extends ComponentConfigParams<
      infer ParamsRenderProps,
      infer ParamsFields
    >
  ? ComponentConfigInternal<
      ParamsRenderProps,
      FieldProps,
      DataShape,
      ParamsFields[keyof ParamsFields] & BaseField
    >
  : ComponentConfigInternal<RenderPropsOrParams, FieldProps, DataShape>;

type RootConfigInternal<
  RootProps extends DefaultComponentProps = DefaultComponentProps,
  UserField extends BaseField = {}
> = Partial<
  ComponentConfigInternal<
    WithChildren<RootProps>,
    AsFieldProps<RootProps>,
    RootData<AsFieldProps<RootProps>>,
    UserField,
    ResolverRootProps<RootProps>
  >
>;

// DEPRECATED - remove old generics in favour of Params
export type RootConfig<
  RootPropsOrParams extends LeftOrExactRight<
    RootPropsOrParams,
    DefaultComponentProps,
    ComponentConfigParams
  > = DefaultComponentProps
> = RootPropsOrParams extends ComponentConfigParams<infer Props, never>
  ? Partial<RootConfigInternal<WithChildren<Props>, {}>>
  : RootPropsOrParams extends ComponentConfigParams<
      infer Props,
      infer UserFields
    >
  ? Partial<
      RootConfigInternal<
        WithChildren<Props>,
        UserFields[keyof UserFields] & BaseField
      >
    >
  : Partial<RootConfigInternal<WithChildren<RootPropsOrParams>>>;

type Category<ComponentName> = {
  components?: ComponentName[];
  title?: string;
  visible?: boolean;
  defaultExpanded?: boolean;
};

type ConfigInternal<
  Props extends DefaultComponents = DefaultComponents,
  RootProps extends DefaultComponentProps = DefaultComponentProps,
  CategoryName extends string = string,
  UserField extends {} = {}
> = {
  categories?: Record<CategoryName, Category<keyof Props>> & {
    other?: Category<keyof Props>;
  };
  components: {
    [ComponentName in keyof Props]: Omit<
      ComponentConfigInternal<
        Props[ComponentName],
        Props[ComponentName],
        Omit<ComponentData<Props[ComponentName]>, "type">,
        UserField,
        ResolverRootProps<RootProps>
      >,
      "type"
    >;
  };
  root?: RootConfigInternal<RootProps, UserField>;
};

// This _deliberately_ casts as any so the user can pass in something that widens the types
export type DefaultComponents = Record<string, any>;

// DEPRECATED - remove old generics in favour of Params
export type Config<
  PropsOrParams extends LeftOrExactRight<
    PropsOrParams,
    DefaultComponents,
    ConfigParams
  > = DefaultComponents | ConfigParams,
  RootProps extends DefaultComponentProps = any,
  CategoryName extends string = string
> = PropsOrParams extends ConfigParams<
  infer ParamComponents,
  infer ParamRoot,
  infer ParamCategoryName,
  never
>
  ? ConfigInternal<ParamComponents, ParamRoot, ParamCategoryName[number]>
  : PropsOrParams extends ConfigParams<
      infer ParamComponents,
      infer ParamRoot,
      infer ParamCategoryName,
      infer ParamFields
    >
  ? ConfigInternal<
      ParamComponents,
      ParamRoot,
      ParamCategoryName[number],
      ParamFields[keyof ParamFields] & BaseField
    >
  : PropsOrParams extends ConfigParams<
      infer ParamComponents,
      infer ParamRoot,
      infer ParamCategoryName,
      any
    >
  ? ConfigInternal<ParamComponents, ParamRoot, ParamCategoryName[number], {}>
  : ConfigInternal<PropsOrParams, RootProps, CategoryName>;

export type ExtractConfigParams<UserConfig extends ConfigInternal> =
  UserConfig extends ConfigInternal<
    infer PropsOrParams,
    infer RootProps,
    infer CategoryName,
    infer UserField
  >
    ? {
        props: PropsOrParams;
        rootProps: WithDefaultRootFieldProps<RootProps>;
        categoryNames: CategoryName;
        field: UserField extends { type: string } ? UserField : Field;
      }
    : never;

export type ConfigParams<
  Components extends DefaultComponents = DefaultComponents,
  RootProps extends DefaultComponentProps = any,
  CategoryNames extends string[] = string[],
  UserFields extends FieldsExtension = FieldsExtension
> = {
  components?: Components;
  root?: RootProps;
  categories?: CategoryNames;
  fields?: AssertHasValue<UserFields>;
};

export type ComponentConfigParams<
  Props extends DefaultComponentProps = DefaultComponentProps,
  UserFields extends FieldsExtension = never
> = {
  props: Props;
  fields?: AssertHasValue<UserFields>;
};
