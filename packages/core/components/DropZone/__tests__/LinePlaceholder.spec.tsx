import { render } from "@testing-library/react";
import { useRef } from "react";
import { LinePlaceholder } from "../LinePlaceholder";

type Item = {
  id: string;
  display: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

// [heading------------------]
// [a] [b]
// [footer-------------------]
const items: Item[] = [
  { id: "heading", display: "block", left: 0, top: 0, width: 600, height: 100 },
  {
    id: "a",
    display: "inline-block",
    left: 0,
    top: 100,
    width: 100,
    height: 40,
  },
  {
    id: "b",
    display: "inline-block",
    left: 110,
    top: 100,
    width: 100,
    height: 40,
  },
  {
    id: "footer",
    display: "block",
    left: 0,
    top: 140,
    width: 600,
    height: 100,
  },
];

const contentIds = items.map(({ id }) => id);

const Zone = ({ index }: { index?: number }) => {
  const zoneRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={zoneRef} data-zone>
      {items.map(({ id, display }) => (
        <div key={id} data-puck-component={id} style={{ display }} />
      ))}
      {index !== undefined && (
        <LinePlaceholder
          zoneRef={zoneRef}
          contentIds={contentIds}
          index={index}
        />
      )}
    </div>
  );
};

const renderLine = (index: number) => {
  // The line mounts during a drag, once the zone is on screen
  const { container, rerender } = render(<Zone />);

  rerender(<Zone index={index} />);

  const { left, top, width, height } = container.querySelector<HTMLElement>(
    "[data-puck-line-placeholder]"
  )!.style;

  return { left, top, width, height };
};

describe("LinePlaceholder", () => {
  beforeEach(() => {
    jest
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const item = items.find(({ id }) => id === this.dataset.puckComponent);

        return item
          ? new DOMRect(item.left, item.top, item.width, item.height)
          : new DOMRect(0, 0, 600, 240);
      });
    jest.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(600);
    jest.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(240);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("is horizontal above and below block items", () => {
    expect(renderLine(0)).toMatchObject({ top: "0px", width: "600px" });
    expect(renderLine(4)).toMatchObject({ top: "240px", width: "600px" });
  });

  it("is vertical between inline items", () => {
    expect(renderLine(2)).toMatchObject({
      left: "105px",
      top: "100px",
      height: "40px",
    });
  });

  it("sits beside the inline item where it meets a block one", () => {
    // Between the heading and a: left of a
    expect(renderLine(1)).toMatchObject({
      left: "0px",
      top: "100px",
      height: "40px",
    });
    // Between b and the footer: right of b
    expect(renderLine(3)).toMatchObject({
      left: "210px",
      top: "100px",
      height: "40px",
    });
  });
});
