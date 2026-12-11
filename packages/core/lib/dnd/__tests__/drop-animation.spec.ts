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

  beforeEach(() => {
    animationFrames = [];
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

  const flushAnimation = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("hides the source component and overlay via CSSOM without an id-bearing stylesheet", async () => {
    document.head.innerHTML = "";

    const zone = document.createElement("div");
    const source = makeItem("source-1", 100);
    const overlay = document.createElement("div");
    overlay.setAttribute("data-puck-overlay", "");
    const feedback = document.createElement("div");

    zone.setAttribute("data-puck-dropzone", "root:slot");
    zone.append(source);
    document.body.append(zone, overlay, feedback);
    feedback.getBoundingClientRect = () => rect(300);

    runTargetDropAnimation({
      feedbackElement: feedback,
      itemId: "source-1",
      targetZone: "root:slot",
      getExpectedOrder: () => ["source-1"],
    });

    // No per-drop <style> is injected, so strict style-src CSP has nothing to
    // block and there is no id-dependent hash to allowlist.
    expect(document.head.querySelectorAll("style")).toHaveLength(0);

    // The source is hidden with the same !important priority as the old rule.
    expect(source.style.visibility).toBe("hidden");
    expect(source.style.getPropertyPriority("visibility")).toBe("important");

    // The drag overlay is faded out the same way.
    expect(overlay.style.opacity).toBe("0");
    expect(overlay.style.getPropertyPriority("opacity")).toBe("important");

    animationFrames.forEach((callback) => callback(0));
    await flushAnimation();
  });

  it("hides a freshly remounted target after a cross-zone move", async () => {
    document.head.innerHTML = "";

    const oldZone = document.createElement("div");
    oldZone.setAttribute("data-puck-dropzone", "root:a");
    const newZone = document.createElement("div");
    newZone.setAttribute("data-puck-dropzone", "root:b");
    const oldNode = makeItem("moved", 100);
    const feedback = document.createElement("div");
    oldZone.append(oldNode);
    document.body.append(oldZone, newZone, feedback);
    feedback.getBoundingClientRect = () => rect(300);

    runTargetDropAnimation({
      feedbackElement: feedback,
      itemId: "moved",
      targetZone: "root:b",
      getExpectedOrder: () => ["moved"],
    });

    // React reparents across zone parents: the old node detaches and a brand
    // new node with the same id mounts in the target zone.
    const remounted = makeItem("moved", 0);
    oldNode.remove();
    newZone.append(remounted);

    animationFrames.forEach((callback) => callback(0));

    expect(remounted).not.toBe(oldNode);
    expect(remounted.style.visibility).toBe("hidden");
    expect(remounted.style.getPropertyPriority("visibility")).toBe("important");

    await flushAnimation();
    expect(remounted.style.visibility).toBe("");
  });

  it("hides an overlay mounted after the commit frame", async () => {
    document.head.innerHTML = "";

    const zone = document.createElement("div");
    const existing = makeItem("existing", 100);
    const feedback = document.createElement("div");
    let expectedOrder = ["existing"];
    zone.setAttribute("data-puck-dropzone", "root:slot");
    zone.append(existing);
    document.body.append(zone, feedback);
    feedback.getBoundingClientRect = () => rect(300);

    // Hold the glide animation open so cleanup does not run before the late
    // overlay mounts.
    let resolveGlide: () => void = () => undefined;
    const glideFinished = new Promise<void>((resolve) => {
      resolveGlide = resolve;
    });
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      writable: true,
      value: jest.fn(() => ({ finished: glideFinished })),
    });

    runTargetDropAnimation({
      feedbackElement: feedback,
      targetZone: "root:slot",
      getExpectedOrder: () => expectedOrder,
    });

    const inserted = makeItem("late-inserted", 0);
    expectedOrder = ["late-inserted", "existing"];
    zone.prepend(inserted);
    animationFrames.forEach((callback) => callback(0));

    // The action-bar portal mounts after the commit snapshot.
    const lateOverlay = document.createElement("div");
    lateOverlay.setAttribute("data-puck-overlay", "");
    document.body.appendChild(lateOverlay);

    // Let the MutationObserver deliver its callback.
    await flushAnimation();

    expect(lateOverlay.style.opacity).toBe("0");
    expect(lateOverlay.style.getPropertyPriority("opacity")).toBe("important");

    resolveGlide();
    await flushAnimation();
    expect(lateOverlay.style.opacity).toBe("");
  });

  it("does not let overlapping glides restore a shared element early or leave it hidden", async () => {
    document.head.innerHTML = "";

    const overlay = document.createElement("div");
    overlay.setAttribute("data-puck-overlay", "");
    document.body.appendChild(overlay);

    const makeGlide = (zoneId: string, top: number) => {
      const zone = document.createElement("div");
      zone.setAttribute("data-puck-dropzone", zoneId);
      const item = makeItem(zoneId, top);
      const feedback = document.createElement("div");
      zone.append(item);
      document.body.append(zone, feedback);
      feedback.getBoundingClientRect = () => rect(top);

      let resolveGlide: () => void = () => undefined;
      const finished = new Promise<void>((resolve) => {
        resolveGlide = resolve;
      });
      Object.defineProperty(HTMLElement.prototype, "animate", {
        configurable: true,
        writable: true,
        value: jest.fn(() => ({ finished })),
      });

      runTargetDropAnimation({
        feedbackElement: feedback,
        itemId: zoneId,
        targetZone: zoneId,
        getExpectedOrder: () => [zoneId],
      });
      animationFrames.splice(0).forEach((callback) => callback(0));
      return { resolveGlide };
    };

    const glideA = makeGlide("zone-a", 100);
    const glideB = makeGlide("zone-b", 200);

    // Both glides share the global overlay and both hide it.
    expect(overlay.style.opacity).toBe("0");

    glideA.resolveGlide();
    await flushAnimation();
    // Glide B still needs the overlay hidden.
    expect(overlay.style.opacity).toBe("0");

    glideB.resolveGlide();
    await flushAnimation();
    // Last release restores the original (absent) inline value.
    expect(overlay.style.opacity).toBe("");
    expect(overlay.style.getPropertyPriority("opacity")).toBe("");
  });

  it("hides the committed new item and restores every inline override after cleanup", async () => {
    document.head.innerHTML = "";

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

    // The newly committed item is hidden directly, not via a second dynamic
    // stylesheet rule containing its id.
    expect(inserted.style.visibility).toBe("hidden");
    expect(inserted.style.getPropertyPriority("visibility")).toBe("important");
    expect(document.head.querySelectorAll("style")).toHaveLength(0);

    // Let the glide animation's resolved finished promise run cleanup.
    await flushAnimation();

    expect(inserted.style.visibility).toBe("");
    expect(inserted.style.getPropertyPriority("visibility")).toBe("");
    expect(
      document.body.querySelector('[inert][style*="2147483647"]')
    ).toBeNull();
  });

  it("restores a pre-existing inline value instead of clearing it", async () => {
    document.head.innerHTML = "";

    const zone = document.createElement("div");
    const source = makeItem("source-2", 100);
    source.style.visibility = "visible";
    const feedback = document.createElement("div");

    zone.setAttribute("data-puck-dropzone", "root:slot");
    zone.append(source);
    document.body.append(zone, feedback);
    feedback.getBoundingClientRect = () => rect(300);

    runTargetDropAnimation({
      feedbackElement: feedback,
      itemId: "source-2",
      targetZone: "root:slot",
      getExpectedOrder: () => ["source-2"],
    });

    expect(source.style.visibility).toBe("hidden");

    animationFrames.forEach((callback) => callback(0));
    await flushAnimation();

    expect(source.style.visibility).toBe("visible");
    expect(source.style.getPropertyPriority("visibility")).toBe("");
  });
});
