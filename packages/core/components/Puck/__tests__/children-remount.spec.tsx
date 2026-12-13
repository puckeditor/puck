import { useEffect } from "react";
import { act, cleanup, render } from "@testing-library/react";
import "@testing-library/jest-dom";

jest.mock("../styles.module.css");

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }),
});

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver =
  ResizeObserver as unknown as typeof window.ResizeObserver;

const originalConsoleError = console.error;
jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
  if (
    args.some((arg) => String(arg).includes("Could not parse CSS stylesheet"))
  ) {
    return;
  }
  originalConsoleError(...(args as Parameters<typeof console.error>));
});
jest.spyOn(console, "warn").mockImplementation(() => {});

import { Puck } from "../index";

let mounts = 0;
let unmounts = 0;

// Counts how many times it mounts and unmounts. A remount shows up as
// a second mount and an unmount, even if the DOM looks identical afterwards.
const Probe = () => {
  useEffect(() => {
    mounts++;

    return () => {
      unmounts++;
    };
  }, []);

  return <input data-testid="probe-input" defaultValue="" />;
};

describe("Puck children", () => {
  beforeEach(() => {
    mounts = 0;
    unmounts = 0;
  });

  afterEach(() => {
    cleanup();
  });

  // With the iframe the preview goes LOADING -> MOUNTED (AutoFrame's mount
  // effect) -> READY (after load and styles). Custom layout children must
  // survive the switch out of LOADING, otherwise their local state is lost.
  // This uses the real dnd-kit provider on purpose: it mounts during LOADING.
  it("does not remount children when the preview mounts", async () => {
    render(
      <Puck config={{ components: {} }} data={{}}>
        <Probe />
        <Puck.Preview />
      </Puck>
    );

    // Let the iframe finish loading so the later READY transition is covered
    await act(async () => {});

    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });
});
