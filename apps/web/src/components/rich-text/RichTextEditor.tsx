import { type RichTextDoc, richTextExtensions } from "@jobtracker/shared";
import type Mention from "@tiptap/extension-mention";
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

export function RichTextEditor({ label, value, onChange, placeholder, className, recordId, invalid = false, describedBy }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const recordIdRef = useRef(recordId);
  recordIdRef.current = recordId;

  const editor = useEditor({
    extensions: [...webExtensions(() => recordIdRef.current), Placeholder.configure({ placeholder })],
    content: value,
    editorProps: { attributes: contentAttributes(label, invalid, describedBy) },
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  useEffect(() => {
    editor.setOptions({ editorProps: { attributes: contentAttributes(label, invalid, describedBy) } });
  }, [editor, label, invalid, describedBy]);

  // A value that differs from the content came from outside (a refetch, an undo): show it.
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
