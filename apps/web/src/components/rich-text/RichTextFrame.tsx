import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function RichTextFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-slot="rich-text-frame" className={cn("flex w-full min-w-0 flex-col rounded-card border border-input bg-transparent", className)}>
      {children}
    </div>
  );
}

export const richTextSize = "text-base md:text-body";

export const richTextEditorContent = `rich-text min-h-rich-text px-card py-rich-text-y normal-nums outline-none ${richTextSize}`;
