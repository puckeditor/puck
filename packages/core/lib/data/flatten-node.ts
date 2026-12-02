import flat from "flat";
import { ComponentData, Config, RootData, UserGenerics } from "../../types";
import { stripSlots } from "./strip-slots";
import { isPlainObject } from "../is-plain-object";

// Explicitly destructure to account for flat module issues: https://github.com/puckeditor/puck/issues/1089
const { unflatten } = flat;

const emptyArrayStr = "__puck_[]";
const emptyObjectStr = "__puck_{}";

function flattenProps(props: Record<string, unknown> = {}) {
  const result: Record<string, unknown> = {};

  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value) || isPlainObject(value)) {
      const entries = Object.entries(value);
      if (!entries.length) {
        result[path] = Array.isArray(value) ? emptyArrayStr : emptyObjectStr;
        return;
      }
      for (const [key, child] of entries)
        visit(child, path ? `${path}.${key}` : key);
    } else {
      result[path] = value;
    }
  };

  for (const key of Object.keys(props)) visit(props[key], key);
  return result;
}

function decodeEmptyObjects(props: Record<string, any> = {}) {
  const result: Record<string, any> = {};

  for (const key in props) {
    if (!Object.prototype.hasOwnProperty.call(props, key)) continue;

    const val = props[key];

    if (val === emptyArrayStr) {
      result[key] = [];
    } else if (val === emptyObjectStr) {
      result[key] = {};
    } else {
      result[key] = val;
    }
  }

  return result;
}

export const flattenNode = <
  UserConfig extends Config = Config,
  G extends UserGenerics<UserConfig> = UserGenerics<UserConfig>
>(
  node: ComponentData | RootData,
  config: UserConfig
) => {
  return {
    ...node,
    props: flattenProps(stripSlots(node, config).props),
  };
};

type IndexTree = number | IndexTree[] | { [key: string]: IndexTree };

export const expandNode = (node: ComponentData | RootData) => {
  const flatProps = decodeEmptyObjects(node.props);
  const values = Object.values(flatProps);

  // flat also expands class instances whose default tag is "[object Object]".
  // Rebuild the paths from indexes in that case, keeping the values untouched.
  if (
    values.some(
      (value) =>
        Object.prototype.toString.call(value) === "[object Object]" &&
        !isPlainObject(value)
    )
  ) {
    const indexes = Object.fromEntries(
      Object.keys(flatProps).map((key, i) => [key, i])
    );
    const restore = (value: IndexTree): unknown => {
      if (typeof value === "number") return values[value];
      if (Array.isArray(value)) return value.map(restore);
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, restore(entry)])
      );
    };
    return {
      ...node,
      props: restore(unflatten<typeof indexes, IndexTree>(indexes)) as Record<
        string,
        unknown
      >,
    };
  }

  return {
    ...node,
    props: unflatten<typeof flatProps, Record<string, unknown>>(flatProps),
  };
};
