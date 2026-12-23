/** Fallback component. Should not contain any tiptap imports (except for types) */

import getClassNameFactory from "../../../lib/get-class-name-factory";
import styles from "../styles.module.css";
import { RichtextField } from "../../../types";
import { sanitizeFallbackHtml } from "../lib/sanitize-fallback-html";

const getClassName = getClassNameFactory("RichTextEditor", styles);

export function RichTextRenderFallback({
  content,
  field,
}: {
  content: string;
  field: RichtextField;
}) {
  return (
    <div className={getClassName()}>
      <div
        className="rich-text"
        dangerouslySetInnerHTML={{
          __html: sanitizeFallbackHtml(content, field.options),
        }}
      />
    </div>
  );
}
