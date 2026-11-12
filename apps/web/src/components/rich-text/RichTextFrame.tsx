import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The box a rich-text value sits in: its toolbar and text area, stacked.
export function RichTextFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-slot="rich-text-frame" className={cn("flex w-full min-w-0 flex-col rounded-frame border border-input bg-transparent dark:bg-input/30", className)}>
      {children}
    </div>
  );
}

// The editor's text area. Below `md` the text is 16px like every input, so phones do not zoom in on focus.
export const richTextEditorContent = "rich-text min-h-rich-text px-rich-text-x py-rich-text-y text-base outline-none md:text-body";
