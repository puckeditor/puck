import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Loader } from "../index";

jest.mock("../styles.module.css");

describe("Loader", () => {
  it("exposes a labelled status role so the label is permitted", () => {
    render(<Loader />);

    expect(screen.getByRole("status", { name: "loading" })).toBeInTheDocument();
  });
});
