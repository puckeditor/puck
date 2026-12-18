import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ViewportControls } from "../index";
import { defaultDictionary, getMessage } from "../../../lib/dictionary";

jest.mock("../styles.module.css");
jest.mock("../../IconButton/styles.module.css");
jest.mock("../../Loader/styles.module.css");

const mockState = {
  dictionary: { "viewport-zoom-select": "Niveau de zoom" } as Record<
    string,
    string
  >,
  viewports: [],
  state: { ui: { viewports: { current: { width: 360 } } } },
};

jest.mock("../../../store", () => ({
  useAppStore: (selector: (s: typeof mockState) => unknown) =>
    selector(mockState),
}));

describe("ViewportControls", () => {
  it("gives the zoom select an accessible name from the dictionary", () => {
    render(
      <ViewportControls
        autoZoom={1}
        zoom={1}
        onViewportChange={jest.fn()}
        onZoom={jest.fn()}
      />
    );

    expect(
      screen.getByRole("combobox", { name: "Niveau de zoom" })
    ).toBeInTheDocument();
  });

  it("defaults the zoom select label to English", () => {
    expect(getMessage({}, "viewport-zoom-select")).toBe("Zoom level");
    expect(defaultDictionary["viewport-zoom-select"]).toBe("Zoom level");
  });
});
