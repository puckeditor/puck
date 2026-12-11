/** Used by the fallback components. Should not contain any tiptap imports (except for types) */

import { FilterXSS, type IWhiteList } from "xss";
import type { PuckRichTextOptions } from "../extension";

type Options = Partial<PuckRichTextOptions> | undefined;
type ExtensionName = keyof PuckRichTextOptions;

// The tags (and attributes) each PuckRichText extension parses
const extensionTags: { [Name in ExtensionName]?: IWhiteList } = {
  paragraph: { p: [] },
  heading: { h1: [], h2: [], h3: [], h4: [], h5: [], h6: [] },
  bold: { strong: [], b: [] },
  italic: { em: [], i: [] },
  underline: { u: [] },
  strike: { s: [], del: [], strike: [] },
  code: { code: [] },
  codeBlock: { pre: [], code: [] },
  blockquote: { blockquote: [] },
  hardBreak: { br: [] },
  horizontalRule: { hr: [] },
  link: { a: ["href", "target", "rel"] },
  listItem: { li: [] },
  bulletList: { ul: [] },
  orderedList: { ol: ["start"] },
};

// Node types textAlign applies to, and their tags. Matches ../extension
const alignTags: Record<string, RegExp> = {
  paragraph: /^p$/,
  heading: /^h[1-6]$/,
};
const defaultAlignTypes = ["heading", "paragraph"];

const headingLevels = [1, 2, 3, 4, 5, 6] as const;

// Lists are only registered alongside listItem (see ../extension)
const listExtensions: ExtensionName[] = ["bulletList", "orderedList"];

/**
 * Allow the tags that the configured PuckRichText extensions parse, so the
 * fallback matches what tiptap renders once it loads. Tags from custom
 * `tiptap.extensions` are stripped (their text is kept).
 */
const getWhiteList = (options: Options = {}): IWhiteList => {
  const isEnabled = (name: ExtensionName) =>
    options[name] !== false &&
    !(listExtensions.includes(name) && options.listItem === false);

  const whiteList: IWhiteList = {};

  for (const [name, tags] of Object.entries(extensionTags)) {
    if (isEnabled(name as ExtensionName)) Object.assign(whiteList, tags);
  }

  const levels = options.heading ? options.heading.levels : undefined;

  for (const level of headingLevels) {
    if (levels && !levels.includes(level)) delete whiteList[`h${level}`];
  }

  if (options.textAlign !== false) {
    const types = options.textAlign?.types ?? defaultAlignTypes;

    for (const tag of Object.keys(whiteList)) {
      if (types.some((type) => alignTags[type]?.test(tag))) {
        whiteList[tag] = ["style"];
      }
    }
  }

  return whiteList;
};

/**
 * Sanitizes stored richtext HTML for the fallbacks, which render before the
 * tiptap schema has loaded. `href` values are limited to safe protocols, and
 * `style` to `text-align`.
 */
export const sanitizeFallbackHtml = (content: unknown, options?: Options) => {
  if (typeof content !== "string" || !content) return "";

  return new FilterXSS({
    whiteList: getWhiteList(options),
    stripIgnoreTag: true,
    stripIgnoreTagBody: ["script", "style"],
    css: { whiteList: { "text-align": true } },
  }).process(content);
};
