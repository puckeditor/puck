import { act, renderHook } from "@testing-library/react";
import { ReactNode, useEffect } from "react";
import { createStore } from "zustand";
import { appStoreContext, createAppStore } from "../../../../store";
import { fieldContextStore } from "../../store";
import { useLocalValue } from "../use-local-value";

const items = (quote: string) => [{ quote }];

const setup = (path: string) => {
  const appStore = createAppStore();
  const fieldStore = createStore<Record<string, any>>(() => ({
    items: items(""),
    title: "",
  }));

  let commits = 0;

  const { result } = renderHook(
    () => {
      useEffect(() => {
        commits++;
      });

      return useLocalValue(path, () => {});
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <appStoreContext.Provider value={appStore}>
          <fieldContextStore.ctx.Provider value={fieldStore}>
            {children}
          </fieldContextStore.ctx.Provider>
        </appStoreContext.Provider>
      ),
    }
  );

  return {
    getValue: () => result.current[0],
    getCommits: () => commits,
    change: (value: any) => act(() => result.current[1](value)),
    setFocus: (focus: string | null) =>
      act(() => appStore.getState().setUi({ field: { focus } })),
    setStore: (value: Record<string, any>) =>
      act(() => fieldStore.setState(value)),
  };
};

describe("useLocalValue", () => {
  it("follows the store with a single commit while a subfield is edited", () => {
    const { getCommits, getValue, setFocus, setStore } = setup("items");
    setFocus("items[0].quote");

    const before = getCommits();
    setStore({ items: items("a") });

    expect(getValue()).toEqual(items("a"));
    expect(getCommits() - before).toBe(1);
  });

  it("ignores the store while focused, and follows it again on blur", () => {
    const { change, getValue, setFocus, setStore } = setup("title");
    setFocus("title");
    change("ab");

    setStore({ title: "a" });
    expect(getValue()).toBe("ab");

    setFocus(null);
    expect(getValue()).toBe("a");
  });

  it("keeps a change that isn't in the store yet", () => {
    const { change, getValue, setStore } = setup("title");

    change("a");
    expect(getValue()).toBe("a");

    setStore({ title: "b" });
    expect(getValue()).toBe("b");
  });

  it("follows the store after the current value is set again", () => {
    const { change, getValue, setStore } = setup("title");

    change("");
    setStore({ title: "a" });

    expect(getValue()).toBe("a");
  });

  it("doesn't render again when the current value is set again", () => {
    const { change, getCommits } = setup("title");

    // React may render once more before it starts to skip these updates
    change("");
    const before = getCommits();
    change("");
    change("");

    expect(getCommits()).toBe(before);
  });

  it("settles when the value is NaN", () => {
    const { getValue, setStore } = setup("title");

    setStore({ title: NaN });

    expect(getValue()).toBeNaN();
  });
});
