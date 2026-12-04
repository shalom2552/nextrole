import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import { getSchema } from "@tiptap/core";
import type Mention from "@tiptap/extension-mention";
import { DOMSerializer } from "@tiptap/pm/model";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const schema = getSchema(
  richTextExtensions.map((extension) =>
    extension.name === "mention" ? (extension as typeof Mention).configure({ HTMLAttributes: { class: "text-primary-ink underline underline-offset-2" } }) : extension,
  ),
);

const serializer = DOMSerializer.fromSchema(schema);

const directed = ":is(p, h1, h2, h3, h4, h5, h6, li, blockquote):not(:is(li, blockquote) > *)";

const textblocks = "p, h1, h2, h3, h4, h5, h6";

function draw(box: HTMLElement, value: RichTextDoc) {
  box.replaceChildren(serializer.serializeFragment(schema.nodeFromJSON(value).content));
  for (const block of box.querySelectorAll(directed)) block.setAttribute("dir", "auto");
  for (const block of box.querySelectorAll(textblocks)) {
    if (block.lastChild === null || block.lastChild.nodeName === "BR") block.append(document.createElement("br"));
  }
}

export function RichTextView({ value, className }: { value: RichTextDoc; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (box.current) draw(box.current, value);
  }, [value]);
  return <div ref={box} className={cn("rich-text normal-nums whitespace-break-spaces wrap-break-word", className)} />;
}
