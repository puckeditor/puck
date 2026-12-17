import { useEffect, useRef } from "react";
import { useBrowserLayoutEffect } from "./use-browser-layout-effect";

/**
 * Call `onChange` whenever the media query matches or stops matching.
 *
 * Calls it once on mount, and then whenever the media query changes.
 *
 * @param query The media query string to watch.
 * @param onChange Callback invoked with `true` if the query matches, `false` otherwise.
 */
export const useWatchMediaQuery = (
  query: string,
  onChange: (matches: boolean) => void
) => {
  // Latest callback, so an inline `onChange` doesn't re-subscribe
  const latest = useRef(onChange);

  useBrowserLayoutEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    const list = window.matchMedia(query);
    const notify = () => latest.current(list.matches);

    notify();
    list.addEventListener("change", notify);

    return () => list.removeEventListener("change", notify);
  }, [query]);
};
