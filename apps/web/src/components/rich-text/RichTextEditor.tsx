import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import type Mention from "@tiptap/extension-mention";
import { Extension, type Node as TiptapNode } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { FoldContent } from "../Fold";
import { useScrollEdges } from "../scroll-edges";
import { autoDirection } from "./auto-direction";
import { links } from "./links";
import { markdownClipboard } from "./markdown-clipboard";
import { mentionSuggestion } from "./MentionList";
import { MentionView } from "./MentionView";
import { RichTextFrame, richTextDocumentContent, richTextEditorContent, richTextSize } from "./RichTextFrame";
import { useHeightSlide } from "../height-motion";
import { RichTextToolbar } from "./RichTextToolbar";
import { taskName } from "./task-name";
import { scrollerOf, shownSpan } from "../page-scroller";
import { showsValue } from "./shows-value";

interface RichTextEditorProps {
  label: string;
  value: RichTextDoc | null;
  onChange: (value: RichTextDoc | null) => void;
  onCommit: (value: RichTextDoc | null) => void;
  placeholder?: string;
  className?: string;
  recordId?: string;
  invalid?: boolean;
  describedBy?: string;
  capped?: boolean;
  document?: boolean;
  tint?: string;
  ref?: Ref<RichTextEditorHandle>;
}

export interface RichTextEditorHandle {
  focusEnd: () => void;
}

function contentAttributes(label: string, invalid: boolean, describedBy: string | undefined, focused: boolean, document: boolean): Record<string, string> {
  return {
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": label,
    class: document ? richTextDocumentContent : richTextEditorContent,
    spellcheck: String(focused),
    ...(invalid && { "aria-invalid": "true" }),
    ...(describedBy && { "aria-describedby": describedBy }),
  };
}

const saveKey = Extension.create({
  name: "saveKey",
  priority: 1000,
  addKeyboardShortcuts: () => ({ "Mod-Enter": () => true }),
});

function taskItemNodeView(extension: TiptapNode, onUnfocusedToggle: (editor: Editor) => void) {
  return extension.extend({
    addNodeView() {
      return ({ node, editor, getPos }) => {
        let currentNode = node;
        const listItem = document.createElement("li");
        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        const content = document.createElement("div");

        const updateLabel = (item: typeof node) => {
          checkbox.setAttribute("aria-label", taskName(item.firstChild?.textContent));
        };

        listItem.dataset.type = "taskItem";
        listItem.dataset.checked = String(Boolean(node.attrs.checked));
        label.contentEditable = "false";
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(node.attrs.checked);
        updateLabel(node);
        checkbox.addEventListener("mousedown", (event) => event.preventDefault());
        checkbox.addEventListener("change", (event) => {
          const checked = (event.target as HTMLInputElement).checked;
          if (!editor.isEditable || typeof getPos !== "function") {
            checkbox.checked = Boolean(currentNode.attrs.checked);
            return;
          }
          const position = getPos();
          if (typeof position !== "number") return;
          const { tr } = editor.state;
          const live = tr.doc.nodeAt(position);
          if (!live) return;
          tr.setNodeMarkup(position, undefined, { ...live.attrs, checked });
          editor.view.dispatch(tr);
          if (!editor.isFocused) onUnfocusedToggle(editor);
        });

        label.append(checkbox);
        listItem.append(label, content);

        return {
          dom: listItem,
          contentDOM: content,
          update(updatedNode) {
            if (updatedNode.type !== currentNode.type) return false;
            currentNode = updatedNode;
            listItem.dataset.checked = String(Boolean(updatedNode.attrs.checked));
            checkbox.checked = Boolean(updatedNode.attrs.checked);
            updateLabel(updatedNode);
            return true;
          },
          ignoreMutation(mutation) {
            if (mutation.type === "selection") return false;
            return !content.contains(mutation.target) || content === mutation.target;
          },
        };
      };
    },
  });
}

function webExtensions(recordId: () => string | undefined, onUnfocusedToggle: (editor: Editor) => void) {
  return richTextExtensions.map((extension) => {
    if (extension.name === "mention") {
      return (extension as typeof Mention)
        .extend({
          addNodeView() {
            return ReactNodeViewRenderer(MentionView);
          },
        })
        .configure({ suggestion: mentionSuggestion(recordId) });
    }
    if (extension.name === "taskItem") return taskItemNodeView(extension as TiptapNode, onUnfocusedToggle);
    return extension;
  });
}

const edgeKeys = Extension.create({
  name: "edgeKeys",
  addKeyboardShortcuts() {
    const toEdge = (end: boolean) => () => {
      const { editor } = this;
      editor.commands.focus(end ? "end" : "start", { scrollIntoView: false });
      const scroller = scrollerOf(editor.view.dom);
      const target = end ? scroller.scrollHeight - scroller.clientHeight : 0;
      const shift = target - scroller.scrollTop;
      const caret = editor.view.coordsAtPos(editor.state.selection.head);
      const frame = shownSpan(scroller);
      const shows = caret.top - shift >= frame.top && caret.bottom - shift <= frame.bottom;
      if (shows) scroller.scrollTop = target;
      else editor.commands.scrollIntoView();
      return true;
    };
    return { "Mod-Home": toEdge(false), "Mod-End": toEdge(true) };
  },
});

function caretRoom(dom: () => Element | undefined) {
  const fade = () => tokenWidth("--spacing-scroll-fade");
  const side = (name: "scrollPaddingTop" | "scrollPaddingBottom") => {
    const at = dom();
    return fade() + (at ? Number.parseFloat(getComputedStyle(scrollerOf(at))[name]) || 0 : 0);
  };
  return {
    get left() {
      return fade();
    },
    get right() {
      return fade();
    },
    get top() {
      return side("scrollPaddingTop");
    },
    get bottom() {
      return side("scrollPaddingBottom");
    },
  };
}

export function RichTextEditor({ label, value, onChange, onCommit, placeholder, className, recordId, invalid = false, describedBy, capped = false, document = false, tint, ref }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;
  const recordIdRef = useRef(recordId);
  recordIdRef.current = recordId;
  const [focused, setFocused] = useState(false);
  const box = useHeightSlide<HTMLDivElement>(focused);

  const editorRef = useRef<Editor | null>(null);
  const [room] = useState(() => caretRoom(() => editorRef.current?.view.dom));
  const editor = useEditor({
    extensions: [
      ...webExtensions(
        () => recordIdRef.current,
        (current) => onCommitRef.current(current.isEmpty ? null : current.getJSON()),
      ),
      saveKey,
      edgeKeys,
      autoDirection,
      links,
      markdownClipboard,
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editorProps: { attributes: contentAttributes(label, invalid, describedBy, focused, document), scrollThreshold: room, scrollMargin: room },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  editorRef.current = editor;

  useImperativeHandle(ref, () => ({ focusEnd: () => editor.commands.focus("end", { scrollIntoView: false }) }), [editor]);

  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  const frame = (content: ReactNode) => (
    <RichTextFrame
      ref={document ? undefined : box}
      tint={tint}
      document={document}
      className={cn(!document && "transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive", className)}
    >
      <RichTextToolbar editor={editor} document={document} />
      {content}
    </RichTextFrame>
  );
  if (capped) return frame(<CappedContent editor={editor} />);
  if (document) {
    return frame(
      // biome-ignore lint/a11y/noStaticElementInteractions: clicking blank canvas below text focuses the editor.
      <div
        className="flex min-h-note-canvas-min flex-1 cursor-text flex-col pt-note-canvas-top pb-note-canvas-bottom"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            event.preventDefault();
            editor.commands.focus("end");
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>,
    );
  }
  return frame(
    <FoldContent className={richTextSize}>
      <EditorContent editor={editor} />
    </FoldContent>,
  );
}

function CappedContent({ editor }: { editor: Editor }) {
  const box = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(box, "y");
  useEffect(() => {
    const at = box.current;
    let frame = 0;
    let pressed: number | null = null;
    const showCaret = () => {
      if (editor.isFocused) editor.commands.scrollIntoView();
    };
    const press = (event: MouseEvent) => {
      const plain = event.button === 0 && event.detail === 1 && !event.shiftKey && !editor.isFocused;
      pressed = plain ? (editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null) : null;
    };
    const land = () => {
      if (pressed !== null && editor.isFocused && editor.state.selection.empty) editor.commands.setTextSelection(pressed);
      pressed = null;
      showCaret();
    };
    const landOnceLaidOut = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(land);
    };
    at?.addEventListener("mousedown", press, true);
    editor.on("selectionUpdate", showCaret);
    editor.on("focus", landOnceLaidOut);
    return () => {
      cancelAnimationFrame(frame);
      at?.removeEventListener("mousedown", press, true);
      editor.off("selectionUpdate", showCaret);
      editor.off("focus", landOnceLaidOut);
    };
  }, [editor]);
  return <EditorContent editor={editor} innerRef={box} data-capped="" data-more={more || undefined} onScroll={measure} className={cn("edge-fade-y", richTextSize)} />;
}
