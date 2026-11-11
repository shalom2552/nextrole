import type { RichTextDoc } from "@jobtracker/shared";
import type { Editor } from "@tiptap/react";

// Whether the editor already shows the value, so an outside value (a refetch, an undo) replaces it only when it differs.
export function showsValue(editor: Editor, value: RichTextDoc | null): boolean {
  if (value === null) return editor.isEmpty;
  return editor.schema.nodeFromJSON(value).eq(editor.state.doc);
}
