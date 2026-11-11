import { type RichTextDoc, richTextExtensions } from "@jobtracker/shared";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect } from "react";
import { showsValue } from "./shows-value";

// A rich-text value, read only, styled as in the editor.
export function RichTextView({ label, value }: { label: string; value: RichTextDoc | null }) {
  const editor = useEditor({
    extensions: richTextExtensions,
    content: value,
    editable: false,
    editorProps: { attributes: { "aria-label": label, class: "rich-text outline-none" } },
  });

  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return <EditorContent editor={editor} />;
}
