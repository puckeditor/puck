import { useCallback, useRef } from "react";

// DEPRECATED
// TODO: remove when upgrading to dnd-kit 0.5.1+. Work around for now:
// 0.4.0 keeps adding aria-pressed to handles, but our handles (outline rows,
// array items) are role="group", not buttons, and a11y checkers complain about it.
export const useRemovePressedAttribute = () => {
  const pressedObserverRef = useRef<MutationObserver | null>(null);

  return useCallback((element: Element | null) => {
    // Disconnect any previous observer when the row mounts or unmounts
    pressedObserverRef.current?.disconnect();
    pressedObserverRef.current = null;

    // Return early if the row unmounted, nothing new to observe
    if (!element) return;

    // Observe the row element for changes to the `aria-pressed` attribute and remove it if present
    const observe = () => {
      pressedObserverRef.current?.observe(element, {
        attributeFilter: ["aria-pressed"],
      });
    };

    pressedObserverRef.current = new MutationObserver(() => {
      const current = element.getAttribute("aria-pressed");

      if (current === null) return;

      // Disconnect to avoid triggering callback again
      pressedObserverRef.current?.disconnect();

      element.removeAttribute("aria-pressed");

      // Re-observe the element for future changes to `aria-pressed`
      observe();
    });

    observe();
  }, []);
};
