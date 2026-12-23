import { useCallback, useState } from "react";
import { useDeepField } from "./use-deep-field";
import { useIsFocused } from "./use-is-focused";

type UseLocalValueOptions = {
  /**
   * Set false to skip tracking store updates. When false, returns a stable
   * `undefined` value and the untouched `onChange`, so callers won't re-render
   * when the field store value changes.
   */
  tracked?: boolean;
  /**
   * Returned in place of a nullish value.
   */
  fallback?: any;
};

/**
 * Track a field's value in local state, seeded and kept in sync from the field
 * store.
 *
 * The store is a shared channel: the subscription in Fields writes every
 * committed change into it. Because `resolveData` is async, a commit can land
 * carrying the value from a keystroke the user has already typed past, which
 * would overwrite what they're typing and reset the caret. Local state is
 * private, so holding the value here and ignoring the store while the field is
 * focused keeps the edit intact. On blur it re-syncs from the store.
 */
export const useLocalValue = (
  path: string,
  onChange: (value: any, ...rest: any[]) => void,
  { tracked = true, fallback }: UseLocalValueOptions = {}
) => {
  const value = useDeepField(path, tracked);
  const isFocused = useIsFocused(path);

  // One object, so that the local value and what it was synced from can't get
  // out of step. React can apply an update for an unchanged value after the sync.
  const [state, setState] = useState({
    localValue: value,
    value,
    isFocused,
    tracked,
  });

  const onChangeLocal = useCallback(
    (val: any, ...rest: any[]) => {
      // Keep the state for an unchanged value, so that a field that calls
      // onChange in an effect doesn't render forever
      setState((prev) =>
        Object.is(prev.localValue, val) ? prev : { ...prev, localValue: val }
      );

      onChange(val, ...rest);
    },
    [onChange]
  );

  let { localValue } = state;

  // Sync while rendering, as an effect would render the field a second time. For
  // array and object fields, that's on every keystroke in any of their subfields.
  if (
    !Object.is(state.value, value) ||
    state.isFocused !== isFocused ||
    state.tracked !== tracked
  ) {
    // Prevent global state from setting local state if this field is focused
    if (tracked && !isFocused) {
      localValue = value;
    }

    setState({ localValue, value, isFocused, tracked });
  }

  if (!tracked) {
    return [undefined, onChange] as const;
  }

  return [
    typeof fallback !== "undefined" && localValue == null
      ? fallback
      : localValue,
    onChangeLocal,
  ] as const;
};
