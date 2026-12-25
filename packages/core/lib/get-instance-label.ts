import { Config } from "../types";

/**
 * Get the label for a component instance (or the root).
 *
 * Prefers the value returned by the `resolveLabel` component config param, and falls back
 * to the static `label`. Returns undefined if neither is available.
 */
export const getInstanceLabel = (
  { type, id }: { type: string; id: string },
  config: Config,
  resolvedLabels: Record<string, string | undefined>
): string | undefined => {
  const componentConfig =
    type === "root" ? config.root : config.components[type];

  // Ignore labels left over from a config that no longer defines a resolver
  const resolvedLabel = componentConfig?.resolveLabel
    ? resolvedLabels[id]
    : undefined;

  return resolvedLabel ?? componentConfig?.label;
};
