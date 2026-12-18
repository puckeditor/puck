import { useEffect, useLayoutEffect } from "react";

/**
 * Use `useLayoutEffect` in the browser and `useEffect` on the server to avoid React 18 warnings.
 */
export const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
