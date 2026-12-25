import { useEffect } from "react";
import { renderToString } from "react-dom/server.node";
import { act, cleanup, render, waitFor } from "@testing-library/react";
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
  // jsdom doesn't load srcdoc, so this one stops at MOUNTED.
  // This uses the real dnd-kit provider on purpose: it mounts during LOADING.
  it("does not remount children when the preview mounts", async () => {
    render(
      <Puck config={{ components: {} }} data={{}}>
        <Probe />
        <Puck.Preview />
      </Puck>
    );

    await act(async () => {});

    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });

  // A server-rendered iframe can finish loading before React hydrates it, so
  // AutoFrame never receives its load event.
  it("mounts the preview when the iframe loaded before hydration", async () => {
    const config = {
      components: { Text: { render: () => <p>Preview content</p> } },
    };
    const data = { content: [{ type: "Text", props: { id: "text-1" } }] };

    const editor = (
      <Puck config={config} data={data}>
        <Probe />
        <Puck.Preview />
      </Puck>
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(editor);

    // jsdom doesn't load srcdoc, so write it into the frame before hydrating
    const iframe = container.querySelector("iframe")!;
    const frameDoc = iframe.contentDocument!;
    frameDoc.open();
    frameDoc.write(iframe.getAttribute("srcdoc")!);
    frameDoc.close();
    await waitFor(() => expect(frameDoc.readyState).toBe("complete"));

    render(editor, { container, hydrate: true });

    await waitFor(() =>
      expect(iframe.contentDocument?.body).toHaveTextContent("Preview content")
    );

    expect(container.querySelector("iframe")).toBe(iframe);
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });

  // User components may read browser globals while rendering
  it("renders components only in the browser when the iframe is disabled", async () => {
    const renderText = jest.fn(() => <p>Preview content</p>);
    const editor = (
      <Puck
        config={{ components: { Text: { render: renderText } } }}
        data={{ content: [{ type: "Text", props: { id: "text-1" } }] }}
        iframe={{ enabled: false }}
      >
        <Probe />
        <Puck.Preview />
      </Puck>
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(editor);
    expect(renderText).not.toHaveBeenCalled();

    render(editor, { container, hydrate: true });

    await waitFor(() => expect(container).toHaveTextContent("Preview content"));
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });
});
