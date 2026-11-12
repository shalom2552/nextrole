import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The box a rich-text value sits in, editing or read only alike, so switching modes adds or removes the toolbar and keeps the box.
export function RichTextFrame({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("w-full min-w-0 rounded-frame border border-input bg-transparent dark:bg-input/30", className)}>{children}</div>;
}

const richTextArea = "rich-text min-h-rich-text px-rich-text-x py-rich-text-y outline-none";

// The view's text area: body size, like the record's other values.
export const richTextViewContent = `${richTextArea} text-body`;

// The editor's text area. Below `md` the text is 16px like every input, so phones do not zoom in on focus.
export const richTextEditorContent = `${richTextArea} text-base md:text-body`;
