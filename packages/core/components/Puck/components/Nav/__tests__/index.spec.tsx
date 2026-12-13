import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Nav, MenuItem } from "../index";

jest.mock("../styles.module.css");

describe("Nav keyboard accessibility (#1967)", () => {
  it("renders each item as a labelled, focusable button", () => {
    render(
      <Nav
        items={{
          blocks: { label: "Blocks", onClick: jest.fn() },
          outline: { label: "Outline", onClick: jest.fn() },
        }}
      />
    );

    const blocks = screen.getByRole("button", { name: "Blocks" });
    const outline = screen.getByRole("button", { name: "Outline" });

    expect(blocks).toBeInstanceOf(HTMLButtonElement);
    expect(outline).toBeInstanceOf(HTMLButtonElement);
    expect(blocks).toHaveAttribute("type", "button");
    expect(blocks).not.toHaveAttribute("tabindex", "-1");

    // A native button is reachable with the keyboard and receives focus.
    blocks.focus();
    expect(document.activeElement).toBe(blocks);
  });

  it("activates the item through the click handler shared by pointer and keyboard", () => {
    const onClick = jest.fn();
    render(<MenuItem label="Blocks" onClick={onClick} />);

    const button = screen.getByRole("button", { name: "Blocks" });
    fireEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("exposes the selected state with aria-pressed", () => {
    const { rerender } = render(
      <MenuItem label="Outline" onClick={jest.fn()} isActive={false} />
    );

    const button = screen.getByRole("button", { name: "Outline" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    rerender(<MenuItem label="Outline" onClick={jest.fn()} isActive />);
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps items without an action non-interactive", () => {
    render(<MenuItem label="Read-only" />);

    expect(
      screen.queryByRole("button", { name: "Read-only" })
    ).not.toBeInTheDocument();
  });
});
