class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

import { runTargetDropAnimation } from "../drop-animation";

jest.mock("../../get-frame", () => ({
  getFrame: () => document,
}));

const rect = (top: number): DOMRect =>
  ({
    top,
    bottom: top + 100,
    left: 0,
    right: 100,
    width: 100,
    height: 100,
    x: 0,
    y: top,
    toJSON: () => {},
  } as DOMRect);

const makeItem = (id: string, top: number) => {
  const element = document.createElement("div");

  element.setAttribute("data-puck-component", id);
  element.getBoundingClientRect = () => rect(top);

  return element;
};

describe("runTargetDropAnimation", () => {
  let animationFrames: FrameRequestCallback[];

  const flushAnimationFrames = () => {
    const callbacks = animationFrames;

    animationFrames = [];
    callbacks.forEach((callback) => callback(0));
  };

  const flushPromises = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  const getRules = (sheet: CSSStyleSheet) =>
    Array.from(sheet.cssRules).map((rule) => rule.cssText);

  const renderZone = (ids: string[]) => {
    const zone = document.createElement("div");

    zone.setAttribute("data-puck-dropzone", "root:slot");
    ids.forEach((id, index) => zone.append(makeItem(id, index * 100)));
    document.body.append(zone);

    return zone;
  };

  const renderFeedback = () => {
    const feedback = document.createElement("div");

    feedback.getBoundingClientRect = () => rect(300);
    document.body.append(feedback);

    return feedback;
  };

  afterEach(() => {
    delete (document as any).adoptedStyleSheets;
  });

  beforeEach(() => {
    animationFrames = [];
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      animationFrames.push(callback);

      return 1;
    }) as typeof window.requestAnimationFrame;
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      writable: true,
      value: jest.fn(() => ({ finished: Promise.resolve() })),
    });
  });

  it("animates a new drawer item to its inferred committed element", () => {
    const zone = document.createElement("div");
    const existing = makeItem("existing", 100);
    const feedback = document.createElement("div");
    let expectedOrder = ["existing"];

    zone.setAttribute("data-puck-dropzone", "root:slot");
    zone.append(existing);
    document.body.append(zone, feedback);
    feedback.getBoundingClientRect = () => rect(300);

    runTargetDropAnimation({
      feedbackElement: feedback,
      targetZone: "root:slot",
      getExpectedOrder: () => expectedOrder,
    });

    const inserted = makeItem("inserted", 0);
    expectedOrder = ["inserted", "existing"];
    zone.prepend(inserted);
    animationFrames.forEach((callback) => callback(0));

    const copy = document.body.querySelector<HTMLElement>(
      '[inert][style*="2147483647"]'
    );

    expect(copy).not.toBeNull();
    expect(copy?.animate).toHaveBeenCalledWith(
      {
        left: ["0px", "0px"],
        top: ["300px", "0px"],
        width: ["100px", "100px"],
        height: ["100px", "100px"],
      },
      { duration: 250, easing: "ease", fill: "forwards" }
    );
  });

  describe("with adoptedStyleSheets", () => {
    let existingSheet: CSSStyleSheet;

    beforeEach(() => {
      existingSheet = new CSSStyleSheet();

      Object.defineProperty(document, "adoptedStyleSheets", {
        configurable: true,
        writable: true,
        value: [existingSheet],
      });
    });

    it("hides a moved item without adding a style element", async () => {
      renderZone(["moved", "other"]);
      const feedback = renderFeedback();

      runTargetDropAnimation({
        feedbackElement: feedback,
        itemId: "moved",
        targetZone: "root:slot",
        getExpectedOrder: () => ["moved", "other"],
      });

      expect(document.querySelector("style")).toBeNull();
      expect(document.adoptedStyleSheets).toHaveLength(2);
      expect(document.adoptedStyleSheets[0]).toBe(existingSheet);
      expect(getRules(document.adoptedStyleSheets[1])).toEqual([
        '[data-puck-component="moved"] {visibility: hidden !important;}',
        "[data-puck-overlay] {opacity: 0 !important;}",
      ]);

      flushAnimationFrames();
      await flushPromises();

      expect(document.adoptedStyleSheets).toEqual([existingSheet]);
    });

    it("hides a new item once it is committed", async () => {
      const zone = renderZone(["existing"]);
      const feedback = renderFeedback();
      let expectedOrder = ["existing"];

      runTargetDropAnimation({
        feedbackElement: feedback,
        targetZone: "root:slot",
        getExpectedOrder: () => expectedOrder,
      });

      expect(getRules(document.adoptedStyleSheets[1])).toEqual([
        "[data-puck-overlay] {opacity: 0 !important;}",
      ]);

      expectedOrder = ["inserted", "existing"];
      zone.prepend(makeItem("inserted", 0));
      flushAnimationFrames();

      expect(document.querySelector("style")).toBeNull();
      expect(getRules(document.adoptedStyleSheets[1])).toEqual([
        "[data-puck-overlay] {opacity: 0 !important;}",
        '[data-puck-component="inserted"] {visibility: hidden !important;}',
      ]);

      await flushPromises();

      expect(document.adoptedStyleSheets).toEqual([existingSheet]);
    });
  });

  it("falls back to a style element without adoptedStyleSheets", async () => {
    renderZone(["moved"]);
    const feedback = renderFeedback();

    runTargetDropAnimation({
      feedbackElement: feedback,
      itemId: "moved",
      targetZone: "root:slot",
      getExpectedOrder: () => ["moved"],
    });

    const style = document.head.querySelector("style");

    expect(style?.textContent).toContain(
      '[data-puck-component="moved"] { visibility: hidden !important; }'
    );
    expect(style?.textContent).toContain(
      "[data-puck-overlay] { opacity: 0 !important; }"
    );

    flushAnimationFrames();
    await flushPromises();

    expect(document.head.querySelector("style")).toBeNull();
  });
});
