import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { colorStyle } from "../../option-lists/OptionBadge";

export function RichTextFrame({ tint, document = false, className, ref, children }: { tint?: string; document?: boolean; className?: string; ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div
      ref={ref}
      data-slot="rich-text-frame"
      data-document={document || undefined}
      data-tint={tint === undefined ? undefined : ""}
      style={tint === undefined ? undefined : colorStyle(tint)}
      className={cn("flex w-full min-w-0 flex-col bg-transparent", document ? "flex-1" : "rounded-frame border border-input", className)}
    >
      {children}
    </div>
  );
}

export const richTextSize = "text-base md:text-body";

export const richTextEditorContent = `rich-text min-h-rich-text px-card py-rich-text-y outline-none ${richTextSize}`;

export const richTextDocumentContent = "rich-text text-base md:text-document-body outline-none";
