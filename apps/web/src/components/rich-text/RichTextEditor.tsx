import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import type Mention from "@tiptap/extension-mention";
import { Extension } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { mentionSuggestion } from "./MentionList";
import { MentionView } from "./MentionView";
import { RichTextFrame, richTextEditorContent } from "./RichTextFrame";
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
  mentions?: boolean;
}

function contentAttributes(label: string, invalid: boolean, describedBy: string | undefined): Record<string, string> {
  return {
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": label,
    class: richTextEditorContent,
    ...(invalid && { "aria-invalid": "true" }),
    ...(describedBy && { "aria-describedby": describedBy }),
  };
}

const saveKey = Extension.create({
  name: "saveKey",
  priority: 1000,
  addKeyboardShortcuts: () => ({ "Mod-Enter": () => true }),
});

function webExtensions(recordId: () => string | undefined, mentions: boolean) {
  return richTextExtensions.map((extension) =>
    mentions && extension.name === "mention"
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

export function RichTextEditor({ label, value, onChange, placeholder, className, recordId, invalid = false, describedBy, mentions = true }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const recordIdRef = useRef(recordId);
  recordIdRef.current = recordId;

  const editor = useEditor({
    extensions: [...webExtensions(() => recordIdRef.current, mentions), saveKey, Placeholder.configure({ placeholder })],
    content: value,
    editorProps: { attributes: contentAttributes(label, invalid, describedBy) },
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return (
    <RichTextFrame className={cn("transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-[[aria-invalid=true]]:border-destructive", className)}>
      <RichTextToolbar editor={editor} />
      <EditorContent editor={editor} />
    </RichTextFrame>
  );
}
