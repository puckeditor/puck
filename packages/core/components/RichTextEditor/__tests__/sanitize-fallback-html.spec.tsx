import { renderToStaticMarkup } from "react-dom/server.node";
import { RichTextRenderFallback } from "../components/RenderFallback";
import { sanitizeFallbackHtml } from "../lib/sanitize-fallback-html";

describe("sanitizeFallbackHtml", () => {
  it("keeps the formatting the default extensions support", () => {
    const html = [
      '<h2 style="text-align: center">Title</h2>',
      "<p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <code>c</code><br></p>",
      '<p><a target="_blank" rel="noopener noreferrer nofollow" href="https://puckeditor.com">link</a></p>',
      '<ol start="3"><li><p>one</p></li></ol><ul><li><p>two</p></li></ul>',
      "<blockquote><p>quote</p></blockquote><pre><code>code</code></pre><hr>",
    ].join("");

    // cssfilter normalizes the style formatting
    expect(sanitizeFallbackHtml(html)).toBe(
      html.replace("text-align: center", "text-align:center;")
    );
  });

  it.each([
    ["a script", "<p>hi</p><script>alert(1)</script>"],
    ["an event handler", '<img src="x" onerror="alert(1)">'],
    ["an svg", '<svg onload="alert(1)"></svg>'],
    ["an iframe", '<iframe src="javascript:alert(1)"></iframe>'],
    ["a javascript link", '<a href="javascript:alert(1)">x</a>'],
    ["an encoded javascript link", '<a href="jav&#x61;script:alert(1)">x</a>'],
    ["a javascript link with a tab", '<a href="java\tscript:alert(1)">x</a>'],
    ["a data link", '<a href="data:text/html,<script>alert(1)</script>">x</a>'],
    ["a click handler on a link", '<a href="/x" onclick="alert(1)">x</a>'],
  ])("removes %s", (_name, html) => {
    const result = sanitizeFallbackHtml(html);

    expect(result).not.toMatch(/<script|<img|<svg|<iframe/i);
    expect(result).not.toMatch(/javascript:|data:text|on\w+=/i);
  });

  it("only keeps text-align from styles", () => {
    expect(
      sanitizeFallbackHtml(
        '<p style="text-align: right; background: url(x)">hi</p>'
      )
    ).toBe('<p style="text-align:right;">hi</p>');
  });

  it("keeps the text of tags from unknown extensions", () => {
    expect(sanitizeFallbackHtml("<p><mark>hi</mark></p>")).toBe("<p>hi</p>");
  });

  it("follows the configured options", () => {
    const html =
      '<h3>h</h3><p style="text-align: center"><strong>b</strong> <a href="/x">l</a></p>';

    expect(
      sanitizeFallbackHtml(html, {
        bold: false,
        link: false,
        textAlign: false,
        heading: { levels: [1, 2] },
      })
    ).toBe("h<p>b l</p>");
  });

  it("returns an empty string for non-string content", () => {
    expect(sanitizeFallbackHtml(undefined)).toBe("");
    expect(sanitizeFallbackHtml({ type: "doc" })).toBe("");
  });
});

describe("RichTextRenderFallback", () => {
  it("renders sanitized content straight away", () => {
    const html = renderToStaticMarkup(
      <RichTextRenderFallback
        content={
          '<p>Hello <strong>world</strong></p><img src="x" onerror="alert(1)">'
        }
        field={{ type: "richtext" }}
      />
    );

    expect(html).toContain("<p>Hello <strong>world</strong></p>");
    expect(html).not.toContain("onerror");
  });
});
