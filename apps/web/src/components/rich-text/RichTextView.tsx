import { type RichTextDoc, richTextExtensions } from "@jobtracker/shared";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect } from "react";
import { RichTextFrame, richTextViewContent } from "./RichTextFrame";
import { showsValue } from "./shows-value";

// A rich-text value, read only, in the editor's frame without its toolbar.
export function RichTextView({ label, value }: { label: string; value: RichTextDoc | null }) {
  const editor = useEditor({
    extensions: richTextExtensions,
    content: value,
    editable: false,
    editorProps: { attributes: { "aria-label": label, class: richTextViewContent } },
  });

  useEffect(() => {
    if (!showsValue(editor, value)) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  return (
    <RichTextFrame>
      <EditorContent editor={editor} />
    </RichTextFrame>
  );
}
