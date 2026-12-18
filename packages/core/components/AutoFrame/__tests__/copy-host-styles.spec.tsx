import { act, cleanup, render } from "@testing-library/react";
import { autoFrameContext, CopyHostStyles } from "../index";

const MIRROR_SELECTOR = '[data-puck-style-mirror="true"]';

const flush = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};

const createHostStyle = (css: string) => {
  const style = document.createElement("style");
  style.textContent = css;

  return style;
};

const renderCopyHostStyles = async () => {
  const frameDocument = document.implementation.createHTMLDocument("frame");

  render(
    <autoFrameContext.Provider value={{ document: frameDocument, window }}>
      <CopyHostStyles>
        <div />
      </CopyHostStyles>
    </autoFrameContext.Provider>
  );

  await flush();

  const getMirroredCss = () =>
    Array.from(frameDocument.head.querySelectorAll(MIRROR_SELECTOR)).map(
      (el) => el.textContent
    );

  return { getMirroredCss };
};

describe("CopyHostStyles", () => {
  afterEach(() => {
    cleanup();
    document.head.innerHTML = "";
  });

  it("mirrors a host style that is removed and added again", async () => {
    const css = "h1 { color: red; }";
    const { getMirroredCss } = await renderCopyHostStyles();

    const first = createHostStyle(css);
    document.head.appendChild(first);
    await flush();

    expect(getMirroredCss()).toEqual([css]);

    first.remove();
    await flush();

    expect(getMirroredCss()).toEqual([]);

    document.head.appendChild(createHostStyle(css));
    await flush();

    expect(getMirroredCss()).toEqual([css]);
  });

  it("mirrors the same style node when it is inserted again", async () => {
    const css = "h1 { color: red; }";
    const { getMirroredCss } = await renderCopyHostStyles();

    const style = createHostStyle(css);
    document.head.appendChild(style);
    await flush();

    style.remove();
    await flush();

    expect(getMirroredCss()).toEqual([]);

    document.head.appendChild(style);
    await flush();

    expect(getMirroredCss()).toEqual([css]);
  });

  it("keeps the mirror while an identical host style remains", async () => {
    const css = "h1 { color: red; }";
    const { getMirroredCss } = await renderCopyHostStyles();

    const first = createHostStyle(css);
    const second = createHostStyle(css);
    document.head.appendChild(first);
    await flush();

    document.head.appendChild(second);
    first.remove();
    await flush();

    expect(getMirroredCss()).toEqual([css]);

    second.remove();
    await flush();

    expect(getMirroredCss()).toEqual([]);
  });

  it("keeps the CSS of an identical host style when the other one changes", async () => {
    const css = "h1 { color: red; }";
    const changedCss = "h1 { color: blue; }";
    const { getMirroredCss } = await renderCopyHostStyles();

    const first = createHostStyle(css);
    const second = createHostStyle(css);
    document.head.appendChild(first);
    document.head.appendChild(second);
    await flush();

    second.textContent = changedCss;
    await flush();

    expect(getMirroredCss()).toEqual([css, changedCss]);

    second.remove();
    await flush();

    expect(getMirroredCss()).toEqual([css]);
  });
});
