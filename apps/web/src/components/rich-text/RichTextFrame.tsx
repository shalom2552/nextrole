import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { colorStyle } from "../../option-lists/OptionBadge";

export function RichTextFrame({ tint, className, children }: { tint?: string; className?: string; children: ReactNode }) {
  return (
    <div
      data-slot="rich-text-frame"
      data-tint={tint === undefined ? undefined : ""}
      style={tint === undefined ? undefined : colorStyle(tint)}
      className={cn("flex w-full min-w-0 flex-col rounded-card border border-input bg-transparent", className)}
    >
      {children}
    </div>
  );
}

export const richTextSize = "text-base md:text-body";

export const richTextEditorContent = `rich-text min-h-rich-text px-card py-rich-text-y normal-nums outline-none ${richTextSize}`;
