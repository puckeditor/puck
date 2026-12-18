import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useState } from "react";
import { KeyboardTabsOptions, useKeyboardTabs } from "../use-keyboard-tabs";

const labels = ["A", "B", "C", "D"];

const TestTabs = ({
  orientation = "horizontal",
  mode = "auto",
  initialActive = 0,
  hidden = [],
  onSelectTab = () => {},
}: {
  orientation?: KeyboardTabsOptions["orientation"];
  mode?: KeyboardTabsOptions["mode"];
  initialActive?: number;
  hidden?: number[];
  onSelectTab?: (index: number) => void;
}) => {
  const [active, setActive] = useState(initialActive);

  const { getListProps, getTabProps } = useKeyboardTabs({
    count: labels.length,
    orientation,
    activeIndex: active,
    mode,
    isHidden: (index) => hidden.indexOf(index) !== -1,
    onSelectTab: (index) => {
      onSelectTab(index);
      setActive(index);
    },
  });

  return (
    <div role="tablist" {...getListProps()}>
      {labels.map((label, index) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={index === active}
          {...getTabProps(index)}
        >
          {label}
        </button>
      ))}
    </div>
  );
};

const tab = (name: string) => screen.getByRole("tab", { name });

// Keys go to the focused tab, like in a browser. Returns false if prevented
const press = (key: string, init: Record<string, boolean> = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...init });

const tabStops = () =>
  screen
    .getAllByRole("tab")
    .filter((el) => el.tabIndex === 0)
    .map((el) => el.textContent);

describe("useKeyboardTabs", () => {
  it("makes only the active tab reachable with Tab, or the first shown one", () => {
    const { unmount } = render(<TestTabs initialActive={2} />);
    expect(tabStops()).toEqual(["C"]);
    unmount();

    render(<TestTabs initialActive={-1} hidden={[0]} />);
    expect(tabStops()).toEqual(["B"]);
  });

  it("moves focus with the arrow keys of its orientation and wraps around", () => {
    render(<TestTabs orientation="vertical" />);
    tab("A").focus();

    press("ArrowDown");
    expect(tab("B")).toHaveFocus();

    press("ArrowUp");
    press("ArrowUp");
    expect(tab("D")).toHaveFocus();

    // The other axis is left to the browser, e.g. to scroll the page
    expect(press("ArrowRight")).toBe(true);
    expect(tab("D")).toHaveFocus();
  });

  it("moves to the first and last shown tab with Home and End, skipping hidden tabs", () => {
    render(<TestTabs hidden={[1]} />);
    tab("A").focus();

    press("ArrowRight");
    expect(tab("C")).toHaveFocus();

    press("Home");
    expect(tab("A")).toHaveFocus();

    press("End");
    expect(tab("D")).toHaveFocus();
  });

  it("selects the tab the keyboard focuses in auto mode", () => {
    const onSelectTab = jest.fn();
    render(<TestTabs mode="auto" onSelectTab={onSelectTab} />);
    tab("A").focus();

    press("ArrowRight");

    expect(onSelectTab).toHaveBeenCalledWith(1);
    expect(tabStops()).toEqual(["B"]);
  });

  it("only moves focus in manual mode, and selects on click", () => {
    const onSelectTab = jest.fn();
    render(<TestTabs mode="manual" onSelectTab={onSelectTab} />);
    tab("A").focus();

    press("ArrowRight");
    expect(tab("B")).toHaveFocus();
    expect(onSelectTab).not.toHaveBeenCalled();
    expect(tabStops()).toEqual(["A"]);

    fireEvent.click(tab("B"));
    expect(onSelectTab).toHaveBeenCalledWith(1);
  });

  it("ignores keys that don't move focus, modified arrow keys and keys outside a tab", () => {
    const onSelectTab = jest.fn();
    render(<TestTabs onSelectTab={onSelectTab} />);
    tab("A").focus();

    press("Home");
    expect(press("ArrowRight", { altKey: true })).toBe(true);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });

    expect(tab("A")).toHaveFocus();
    expect(onSelectTab).not.toHaveBeenCalled();
  });
});
