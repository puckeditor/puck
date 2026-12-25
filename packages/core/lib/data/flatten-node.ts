import { ComponentData, Config, RootData, UserGenerics } from "../../types";
import { stripSlots } from "./strip-slots";

const isPureObject = (val: any) =>
  val != null && Object.prototype.toString.call(val) === "[object Object]";

const emptyArrayStr = "__puck_[]";
const emptyObjectStr = "__puck_{}";

const isIndex = (key: string) => !isNaN(Number(key));

// Once flattened, a numeric key looks like an array index, and a dot like a nested key.
// Objects with such keys can't be restored, so they are kept as a single value.
const canFlatten = (val: any) =>
  Array.isArray(val) ||
  (isPureObject(val) &&
    !Object.keys(val).some((key) => isIndex(key) || key.includes(".")));

function flatten(
  value: Record<string, any>,
  parentPath: string = "",
  result: Record<string, any> = {}
) {
  Object.keys(value).forEach((key) => {
    const val = value[key];
    const path = parentPath ? `${parentPath}.${key}` : key;

    if (canFlatten(val) && Object.keys(val).length > 0) {
      flatten(val, path, result);
    } else {
      result[path] = val;
    }
  });

  return result;
}

function unflatten(props: Record<string, any>) {
  const result: Record<string, any> = {};

  Object.keys(props).forEach((path) => {
    const keys = path.split(".");
    const lastKey = keys[keys.length - 1];

    const parent = keys.slice(0, -1).reduce((node, key, i) => {
      if (!Object.prototype.hasOwnProperty.call(node, key)) {
        node[key] = isIndex(keys[i + 1]) ? [] : {};
      }

      return node[key];
    }, result);

    parent[lastKey] = props[path];
  });

  return result;
}

function encodeEmptyObjects(props: Record<string, any> = {}) {
  const result: Record<string, any> = {};

  for (const key in props) {
    if (!Object.prototype.hasOwnProperty.call(props, key)) continue;

    const val = props[key];

    if (Array.isArray(val) && val.length === 0) {
      result[key] = emptyArrayStr;
    } else if (isPureObject(val) && Object.keys(val).length === 0) {
      result[key] = emptyObjectStr;
    } else {
      result[key] = val;
    }
  }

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
    props: encodeEmptyObjects(flatten(stripSlots(node, config).props ?? {})),
  };
};

export const expandNode = (node: ComponentData | RootData) => {
  const props = unflatten(decodeEmptyObjects(node.props));

  return {
    ...node,
    props,
  };
};
