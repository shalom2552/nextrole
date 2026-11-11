import { type RichTextDoc, richTextExtensions } from "@jobtracker/shared";
import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { RichTextToolbar } from "./RichTextToolbar";

interface RichTextEditorProps {
  label: string;
  value: RichTextDoc | null;
  onChange: (value: RichTextDoc | null) => void;
  placeholder?: string;
}

function showsValue(editor: Editor, value: RichTextDoc | null): boolean {
  if (value === null) return editor.isEmpty;
  return editor.schema.nodeFromJSON(value).eq(editor.state.doc);
}

// The editor for every rich-text field (decisions D18, D31). An empty document reads as null.
export function RichTextEditor({ label, value, onChange, placeholder }: RichTextEditorProps) {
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
        class: "rich-text min-h-24 px-2.5 py-2 text-base outline-none md:text-sm",
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.isEmpty ? null : editor.getJSON()),
  });

  // A value that differs from the content came from outside (a refetch, an undo): show it.
  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className="w-full min-w-0 rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
      <RichTextToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
