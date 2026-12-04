import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import type Mention from "@tiptap/extension-mention";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { autoDirection } from "./auto-direction";

const viewExtensions = [
  ...richTextExtensions.map((extension) =>
    extension.name === "mention" ? (extension as typeof Mention).configure({ HTMLAttributes: { class: "text-primary-ink underline underline-offset-2" } }) : extension,
  ),
  autoDirection,
];

export function RichTextView({ value, className }: { value: RichTextDoc | null; className?: string }) {
  const editor = useEditor({ extensions: viewExtensions, content: value, editable: false, editorProps: { attributes: { class: cn("rich-text normal-nums", className) } } });
  useEffect(() => {
    editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);
  return <EditorContent editor={editor} />;
}
