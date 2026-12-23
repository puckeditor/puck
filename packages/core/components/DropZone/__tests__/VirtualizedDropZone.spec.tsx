import { act, render, screen } from "@testing-library/react";
import { VirtualizedDropZone } from "../VirtualizedDropZone";

jest.mock("../../../store", () => {
  const appStore = {};
  return { useAppStore: () => null, useAppStoreApi: () => appStore };
});

it("fills the viewport when existing rows shrink without a scroll", () => {
  const ids = Array.from({ length: 60 }, (_, index) => `row-${index}`);
  const measure = new Map<string, () => void>();
  let height = 320;
  const scrollTo = jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  try {
    render(
      <VirtualizedDropZone
        contentIds={ids}
        zoneCompound="root:default-zone"
        renderItem={({ componentId, measureRef }) => (
          <div
            key={componentId}
            ref={(element) => {
              if (element && typeof measureRef === "function") {
                element.getBoundingClientRect = () => ({ height } as DOMRect);
                const resize = () => measureRef(element);
                measure.set(componentId, resize);
                resize();
              }
            }}
          >
            {componentId}
          </div>
        )}
      />
    );
    expect(screen.queryByText("row-12")).toBeNull();
    act(() => {
      height = 28;
      Array.from(measure.values()).forEach((resize) => resize());
    });
    expect(screen.getByText("row-12")).toBeTruthy();
  } finally {
    scrollTo.mockRestore();
  }
});

it("ignores a stale measurement after rows are reordered", () => {
  const ids = Array.from({ length: 20 }, (_, index) => `row-${index}`);
  const measure = new Map<string, () => void>();
  const zone = (contentIds: string[]) => (
    <VirtualizedDropZone
      contentIds={contentIds}
      zoneCompound="root:default-zone"
      renderItem={({ componentId, measureRef }) => (
        <div
          key={componentId}
          ref={(element) => {
            if (element) {
              element.getBoundingClientRect = () =>
                ({ height: window.innerHeight } as DOMRect);
              measure.set(componentId, () => measureRef(element));
            }
          }}
        >
          {componentId}
        </div>
      )}
    />
  );

  const scrollTo = jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  try {
    const { rerender } = render(zone(ids));
    const staleMeasure = measure.get("row-0")!;
    rerender(zone(["row-1", "row-0", ...ids.slice(2)]));

    const rows = () => screen.getAllByText(/^row-/);
    expect(rows()[0].textContent).toBe("row-1");
    const count = rows().length;
    act(() => staleMeasure());
    expect(rows()).toHaveLength(count);

    // Only the current callback should make the first row fill the viewport.
    act(() => measure.get("row-1")!());
    expect(rows().length).toBeLessThan(count);
  } finally {
    scrollTo.mockRestore();
  }
});
