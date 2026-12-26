import { useEditor } from "@tiptap/react";
import type { Extensions, JSONContent, Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { useDebounce } from "use-debounce";
import { UiState } from "../../../types";
import { useAppStoreApi } from "../../../store";

export function useSyncedEditor({
  content,
  onChange,
  extensions,
  editable = true,
  onFocusChange,
  name,
}: {
  content: JSONContent | string;
  onChange: (content: JSONContent | string, uiState?: Partial<UiState>) => void;
  extensions: Extensions;
  editable?: boolean;
  onFocusChange?: (editor: Editor | null) => void;
  name: string | undefined;
}) {
  const [debouncedState, setDebouncedState] = useDebounce<{
    from: number;
    to: number;
    html: string;
  } | null>(null, 50, {
    leading: true,
    maxWait: 200,
  });

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const syncingRef = useRef(false);
  const lastSyncedRef = useRef("");
  const editTimer = useRef<NodeJS.Timeout>(null);
  const isPending = !!editTimer.current;

  const resetTimer = (clearOn: string) => {
    if (editTimer.current) {
      clearTimeout(editTimer.current);
    }

    editTimer.current = setTimeout(() => {
      if (lastSyncedRef.current === clearOn) {
        editTimer.current = null;
      }
    }, 200);
  };

  const appStoreApi = useAppStoreApi();

  const editor = useEditor({
    extensions,
    content,
    editable,
    immediatelyRender: false,
    parseOptions: { preserveWhitespace: "full" },
    onUpdate: ({ editor }) => {
      const storeFocused = appStoreApi.getState().state.ui.field.focus === name;
      const isFocused = storeFocused || editor.isFocused;

      // This can trigger during undo/redo history loads
      if (syncingRef.current || !isFocused) {
        return;
      }

      // Restore store focus state if history undo/redo cleared ui.field.focus
      // while DOM focus remained inside this editor.
      if (!storeFocused && editor.isFocused) {
        onFocusChange?.(editor);
      }

      const html = editor.getHTML();

      const { from, to } = editor.state.selection;

      setDebouncedState({ from, to, html });
      resetTimer(html);

      lastSyncedRef.current = html;
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    const handleFocus = () => {
      onFocusChange?.(editor);
    };

    editor.on("focus", handleFocus);
    return () => {
      editor.off("focus", handleFocus);
    };
  }, [editor, onFocusChange]);

  // Push debounced changes up to parent only when a new edit arrives.
  // Nested fields recreate onChange on render; replaying an old edit can
  // overwrite other changes that have not reached the field store yet.
  useEffect(() => {
    if (debouncedState) {
      const { ui } = appStoreApi.getState().state;

      onChangeRef.current(debouncedState.html, {
        field: {
          ...ui.field,
          metadata: { from: debouncedState.from, to: debouncedState.to },
        },
      });
    }
  }, [debouncedState, appStoreApi]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    editor.setEditable(editable);
  }, [editor, editable]);

  // Bring in external content changes without causing flicker on blur
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    // If the editor currently has pending changes, don't stomp what the user is typing
    if (isPending) {
      return;
    }

    // Compare current doc vs incoming doc; if same, skip
    const current = editor.getHTML();

    if (current === content) return;

    syncingRef.current = true;

    editor.commands.setContent(content, { emitUpdate: false });

    const { ui } = appStoreApi.getState().state;

    if (typeof ui.field.metadata?.from !== "undefined") {
      editor.commands.setTextSelection({
        from: ui.field.metadata.from,
        to: ui.field.metadata.to,
      });
    }

    syncingRef.current = false;
  }, [content, editor, appStoreApi]);

  return editor;
}
