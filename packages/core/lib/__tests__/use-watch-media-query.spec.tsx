import { act, renderHook } from "@testing-library/react";
import { useWatchMediaQuery } from "../use-watch-media-query";

const QUERY = "(min-width: 638px)";

// A media query list whose `matches` the test can flip
const mockMatchMedia = (matches: boolean) => {
  const listeners = new Set<() => void>();
  const list = {
    matches,
    addEventListener: (_type: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      listeners.delete(listener),
  };

  window.matchMedia = jest.fn(
    () => list
  ) as unknown as typeof window.matchMedia;

  return {
    listeners,
    change: (next: boolean) => {
      list.matches = next;
      listeners.forEach((listener) => listener());
    },
  };
};

describe("useWatchMediaQuery", () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("calls onChange after mount and on every change, with the latest callback", () => {
    const media = mockMatchMedia(true);
    const first = jest.fn();
    const second = jest.fn();

    const { rerender } = renderHook(
      ({ onChange }) => useWatchMediaQuery(QUERY, onChange),
      { initialProps: { onChange: first } }
    );

    expect(window.matchMedia).toHaveBeenCalledWith(QUERY);
    expect(first).toHaveBeenCalledWith(true);

    rerender({ onChange: second });
    act(() => media.change(false));

    expect(second).toHaveBeenCalledWith(false);
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("stops listening on unmount", () => {
    const media = mockMatchMedia(false);

    const { unmount } = renderHook(() => useWatchMediaQuery(QUERY, () => {}));
    expect(media.listeners.size).toBe(1);

    unmount();
    expect(media.listeners.size).toBe(0);
  });
});
