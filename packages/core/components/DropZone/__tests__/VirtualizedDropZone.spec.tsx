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
