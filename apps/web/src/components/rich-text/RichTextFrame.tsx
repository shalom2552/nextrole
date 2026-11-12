import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The box a rich-text value sits in, editing or read only alike, so switching modes only adds or removes the toolbar.
export function RichTextFrame({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("w-full min-w-0 rounded-lg border border-input bg-transparent dark:bg-input/30", className)}>{children}</div>;
}

// The text area inside the frame, for the editor's and the view's content alike. Below `md` the text is 16px like every
// input, so phones do not zoom in on focus.
export const richTextContent = "rich-text min-h-rich-text px-rich-text-x py-rich-text-y text-base outline-none md:text-sm";
