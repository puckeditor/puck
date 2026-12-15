"use client";

import type { Editor as TipTapEditor, JSONContent } from "@tiptap/react";
import {
  useEffect,
  useRef,
  useCallback,
  memo,
  MouseEvent,
  lazy,
  Suspense,
} from "react";
import { resolveAndReplaceData } from "../../data/resolve-and-replace-data";

import { EditorFallback } from "../../../components/RichTextEditor/components/EditorFallback";
import { RichTextRenderFallback } from "../../../components/RichTextEditor/components/RenderFallback";
import { FieldTransforms } from "../../../types/API/FieldTransforms";
import { useAppStoreApi } from "../../../store";

import { RichtextField, UiState } from "../../../types";

import { setDeep } from "../../data/set-deep";
import { registerOverlayPortal } from "../../overlay-portal";

import { getSelectorForId } from "../../get-selector-for-id";

const Editor = lazy(() =>
  import("../../../components/RichTextEditor/components/Editor").then((m) => ({
    default: m.Editor,
  }))
);

const RichTextRender = lazy(() =>
  import("../../../components/RichTextEditor/components/Render").then((m) => ({
    default: m.RichTextRender,
  }))
);

const InlineEditorWrapper = memo(
  ({
    value,
    componentId,
    propPath,
    field,
    id,
  }: {
    value: string;
    componentId: string;
    propPath: string;
    field: RichtextField;
    id: string;
  }) => {
    const portalRef = useRef<HTMLDivElement>(null);
    const appStoreApi = useAppStoreApi();

    const onClickHandler = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onClickCaptureHandler = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const itemSelector = getSelectorForId(
        appStoreApi.getState().state,
        componentId
      );

      appStoreApi.getState().setUi({ itemSelector });
    };

    // Register portal once
    useEffect(() => {
      const el = portalRef.current;
      if (!el) return;
      const cleanup = registerOverlayPortal(el, {
        disableDragOnFocus: true,
      });

      // Keep presses from reaching the component's own handlers, which could
      // otherwise preventDefault() and stop the editor from receiving focus.
      // Bubble phase so ProseMirror's handlers inside still run. pointerdown
      // is stopped in React instead, so dnd-kit still receives it.
      const stopPropagation = (e: Event) => e.stopPropagation();
      el.addEventListener("mousedown", stopPropagation);
      el.addEventListener("pointerup", stopPropagation);

      return () => {
        cleanup?.();
        el.removeEventListener("mousedown", stopPropagation);
        el.removeEventListener("pointerup", stopPropagation);
      };
    }, [portalRef.current]);

    const handleChange = useCallback(
      async (content: string | JSONContent, ui?: Partial<UiState>) => {
        const appStore = appStoreApi.getState();
        const node = appStore.state.indexes.nodes[componentId];

        const newProps = setDeep(node.data.props, propPath, content);

        await resolveAndReplaceData(
          { ...node.data, props: newProps },
          appStoreApi.getState,
          "replace",
          true,
          ui
        );
      },
      [appStoreApi, componentId, propPath]
    );

    const handleFocus = useCallback(
      (editor: TipTapEditor) => {
        appStoreApi.setState({
          currentRichText: {
            inlineComponentId: componentId,
            inline: true,
            field,
            editor,
            id,
          },
        });
      },
      [field, componentId]
    );

    if (!field.contentEditable)
      return (
        <Suspense
          fallback={<RichTextRenderFallback content={value} field={field} />}
        >
          <RichTextRender content={value} field={field} />
        </Suspense>
      );

    const editorProps = {
      content: value,
      onChange: handleChange,
      field: field,
      inline: true,
      onFocus: handleFocus,
      id: id,
      name: propPath,
    };

    return (
      <div
        ref={portalRef}
        onClick={onClickHandler}
        onClickCapture={onClickCaptureHandler}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <Suspense fallback={<EditorFallback {...editorProps} />}>
          <Editor {...editorProps} />
        </Suspense>
      </div>
    );
  }
);

InlineEditorWrapper.displayName = "InlineEditorWrapper";

export const getRichTextTransform = (): FieldTransforms => ({
  richtext: ({ value, componentId, field, propPath, isReadOnly }) => {
    const { contentEditable = true, tiptap } = field;
    if (contentEditable === false || isReadOnly) {
      return <RichTextRender content={value} field={field} />;
    }

    const id = `${componentId}_${field.type}_${propPath}`;

    return (
      <InlineEditorWrapper
        key={id}
        value={value}
        componentId={componentId}
        propPath={propPath}
        field={field}
        id={id}
      />
    );
  },
});
