import { type RichTextDoc, richTextExtensions } from "@jobtracker/shared";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { RichTextFrame, richTextEditorContent } from "./RichTextFrame";
import { RichTextToolbar } from "./RichTextToolbar";
import { showsValue } from "./shows-value";

interface RichTextEditorProps {
  label: string;
  value: RichTextDoc | null;
  onChange: (value: RichTextDoc | null) => void;
  placeholder?: string;
  className?: string;
}

export function RichTextEditor({ label, value, onChange, placeholder, className }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: [...richTextExtensions, Placeholder.configure({ placeholder })],
    content: value,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        class: richTextEditorContent,
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  // A value that differs from the content came from outside (a refetch, an undo): show it.
  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return (
    <RichTextFrame className={cn("transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50", className)}>
      <RichTextToolbar editor={editor} />
      <EditorContent editor={editor} />
    </RichTextFrame>
  );
}
