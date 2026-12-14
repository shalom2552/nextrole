import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { colorStyle } from "../../option-lists/OptionBadge";

export function RichTextFrame({ tint, className, ref, children }: { tint?: string; className?: string; ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div
      ref={ref}
      data-slot="rich-text-frame"
      data-tint={tint === undefined ? undefined : ""}
      style={tint === undefined ? undefined : colorStyle(tint)}
      className={cn("flex w-full min-w-0 flex-col rounded-frame border border-input bg-transparent", className)}
    >
      {children}
    </div>
  );
}

export const richTextSize = "text-base md:text-body";

export const richTextEditorContent = `rich-text min-h-rich-text px-card py-rich-text-y outline-none ${richTextSize}`;
