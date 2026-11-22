import type { RichTextDoc } from "@nextrole/shared";
import type { Editor } from "@tiptap/react";

export function showsValue(editor: Editor, value: RichTextDoc | null): boolean {
  if (value === null) return editor.isEmpty;
  return editor.schema.nodeFromJSON(value).eq(editor.state.doc);
}
