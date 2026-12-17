import { KeyboardEvent, MouseEvent, useMemo, useRef } from "react";
import { useBrowserLayoutEffect } from "../../lib/use-browser-layout-effect";

const TAB_INDEX = "data-puck-tab-index";

const neverHidden = () => false;

// The first shown tab after `start`, stepping by 1 or -1 and wrapping around
const findShown = (
  count: number,
  isHidden: (index: number) => boolean,
  start: number,
  step: number
) => {
  for (let i = 1; i <= count; i++) {
    const index = (start + step * i + count) % count;

    if (!isHidden(index)) return index;
  }
};

export type KeyboardTabsOptions = {
  /** The number of tabs in the list */
  count: number;
  /** Which arrow keys move between tabs: left/right or up/down */
  orientation: "horizontal" | "vertical";
  /** The tab reached with the `tab` keyboard key. Normally this is the currently selected tab. When it's -1 or hidden, the first shown tab is used */
  activeIndex: number;
  /** `auto` selects a tab when the keyboard moves focus to it, `manual` only when it's clicked (including Enter and Space) */
  mode: "auto" | "manual";
  /** Handle tab selection. Called with the index of the tab to select */
  onSelectTab: (index: number) => void;
  /** Return whether a tab can't be focused right now, e.g. when CSS hides it. When true the tab is skipped by keyboard navigation */
  isHidden?: (index: number) => boolean;
};

export type ListProps = {
  /** The orientation of the tab list */
  "aria-orientation": "horizontal" | "vertical";
  /** Handle keyboard navigation within the tab list */
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
};

export type TabProps = {
  /** The tab's index, read by the keyboard and click handlers */
  "data-puck-tab-index": number;
  /** The tab index for keyboard navigation */
  tabIndex: number;
  /** Handle click on the tab */
  onClick: (e: MouseEvent<HTMLElement>) => void;
};

export type KeyboardTabsReturn = {
  /** Get the props for the tab list component */
  getListProps: () => ListProps;
  /** Props for an individual tab component */
  getTabProps: (index: number) => TabProps;
};

/**
 * Enable keyboard navigation for tabs.
 *
 * Spread `getListProps()` on the tab list wrapper and `getTabProps(index)` on each tab option.
 */
export const useKeyboardTabs = ({
  count,
  orientation,
  activeIndex,
  mode,
  onSelectTab,
  isHidden = neverHidden,
}: KeyboardTabsOptions): KeyboardTabsReturn => {
  // The handlers read the latest callbacks from here, so inline callbacks don't rebuild them
  const latest = useRef({ onSelectTab, isHidden });

  useBrowserLayoutEffect(() => {
    latest.current = { onSelectTab, isHidden };
  });

  // Uses the prop, not `latest`: refs shouldn't be read during render, and `latest` only updates after it
  const tabStop =
    activeIndex >= 0 && !isHidden(activeIndex)
      ? activeIndex
      : findShown(count, isHidden, -1, 1);

  const onKeyDown = useMemo(() => {
    const [previousKey, nextKey] =
      orientation === "vertical"
        ? ["ArrowUp", "ArrowDown"]
        : ["ArrowLeft", "ArrowRight"];

    return (e: KeyboardEvent<HTMLElement>) => {
      // Leave shortcuts like Alt + Left Arrow (history back) to the browser
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

      const attribute = (e.target as HTMLElement).getAttribute(TAB_INDEX);

      // Not a tab. Checked before `Number`, because `Number(null)` is 0
      if (attribute === null) return;

      const current = Number(attribute);

      // Where to start and which way to step. Home starts before the first tab, End after the last
      const moves: Partial<Record<string, [number, number]>> = {
        [previousKey]: [current, -1],
        [nextKey]: [current, 1],
        Home: [-1, 1],
        End: [count, -1],
      };

      const move = moves[e.key];

      if (!move) return;

      e.preventDefault();

      const index = findShown(count, latest.current.isHidden, move[0], move[1]);

      if (index === undefined || index === current) return;

      e.currentTarget
        .querySelector<HTMLElement>(`[${TAB_INDEX}="${index}"]`)
        ?.focus();

      if (mode === "auto") latest.current.onSelectTab(index);
    };
  }, [count, orientation, mode]);

  // Reads the index from the tab, so every tab shares this one function
  const onClick = useMemo(
    () => (e: MouseEvent<HTMLElement>) =>
      latest.current.onSelectTab(
        Number(e.currentTarget.getAttribute(TAB_INDEX))
      ),
    []
  );

  const getListProps = useMemo(
    () => () => ({ "aria-orientation": orientation, onKeyDown }),
    [orientation, onKeyDown]
  );

  const getTabProps = useMemo(
    () => (index: number) => ({
      [TAB_INDEX]: index,
      tabIndex: index === tabStop ? 0 : -1,
      onClick,
    }),
    [tabStop, onClick]
  );

  const keyboardTabsAPI = useMemo(
    () => ({ getListProps, getTabProps }),
    [getListProps, getTabProps]
  );

  return keyboardTabsAPI;
};
