import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import type Mention from "@tiptap/extension-mention";
import { Extension } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { useScrollEdges } from "../scroll-edges";
import { autoDirection } from "./auto-direction";
import { mentionSuggestion } from "./MentionList";
import { MentionView } from "./MentionView";
import { RichTextFrame, richTextEditorContent, richTextSize } from "./RichTextFrame";
import { RichTextToolbar } from "./RichTextToolbar";
import { showsValue } from "./shows-value";

interface RichTextEditorProps {
  label: string;
  value: RichTextDoc | null;
  onChange: (value: RichTextDoc | null) => void;
  placeholder?: string;
  className?: string;
  recordId?: string;
  invalid?: boolean;
  describedBy?: string;
  capped?: boolean;
  tint?: string;
  ref?: Ref<RichTextEditorHandle>;
}

export interface RichTextEditorHandle {
  focusEnd: () => void;
}

function contentAttributes(label: string, invalid: boolean, describedBy: string | undefined, focused: boolean): Record<string, string> {
  return {
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": label,
    class: richTextEditorContent,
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

function webExtensions(recordId: () => string | undefined) {
  return richTextExtensions.map((extension) =>
    extension.name === "mention"
      ? (extension as typeof Mention)
          .extend({
            addNodeView() {
              return ReactNodeViewRenderer(MentionView);
            },
          })
          .configure({ suggestion: mentionSuggestion(recordId) })
      : extension,
  );
}

export function RichTextEditor({ label, value, onChange, placeholder, className, recordId, invalid = false, describedBy, capped = false, tint, ref }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const recordIdRef = useRef(recordId);
  recordIdRef.current = recordId;
  const [focused, setFocused] = useState(false);

  const fade = tokenWidth("--spacing-scroll-fade");
  const editor = useEditor({
    extensions: [...webExtensions(() => recordIdRef.current), saveKey, autoDirection, Placeholder.configure({ placeholder })],
    content: value,
    editorProps: { attributes: contentAttributes(label, invalid, describedBy, focused), scrollThreshold: fade, scrollMargin: fade },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  useImperativeHandle(ref, () => ({ focusEnd: () => editor.commands.focus("end", { scrollIntoView: false }) }), [editor]);

  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return (
    <RichTextFrame tint={tint} className={cn("transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive", className)}>
      <RichTextToolbar editor={editor} />
      {capped ? <CappedContent editor={editor} /> : <EditorContent editor={editor} />}
    </RichTextFrame>
  );
}

function CappedContent({ editor }: { editor: Editor }) {
  const box = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(box, "y");
  return <EditorContent editor={editor} innerRef={box} data-capped="" data-more={more || undefined} onScroll={measure} className={cn("scroll-py-scroll-fade edge-fade-y", richTextSize)} />;
}
