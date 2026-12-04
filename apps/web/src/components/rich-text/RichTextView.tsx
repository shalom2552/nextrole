import { type RichTextDoc, richTextExtensions } from "@nextrole/shared";
import { getSchema } from "@tiptap/core";
import type Mention from "@tiptap/extension-mention";
import { DOMSerializer } from "@tiptap/pm/model";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { directed, holders } from "./auto-direction";

const schema = getSchema(
  richTextExtensions.map((extension) =>
    extension.name === "mention" ? (extension as typeof Mention).configure({ HTMLAttributes: { class: "text-primary-ink underline underline-offset-2" } }) : extension,
  ),
);

const serializer = DOMSerializer.fromSchema(schema);

const tagsOf = (names: Set<string>) => [...names].flatMap((name) => schema.nodes[name]?.spec.parseDOM?.map((rule) => rule.tag) ?? []).join(", ");

const directedBlocks = `:is(${tagsOf(directed)}):not(:is(${tagsOf(holders)}) > *)`;

const textblocks = "p, h1, h2, h3, h4, h5, h6";

function draw(box: HTMLElement, value: RichTextDoc) {
  box.replaceChildren(serializer.serializeFragment(schema.nodeFromJSON(value).content));
  for (const block of box.querySelectorAll(directedBlocks)) block.setAttribute("dir", "auto");
  for (const block of box.querySelectorAll(textblocks)) {
    if (block.lastChild === null || block.lastChild.nodeName === "BR") block.append(document.createElement("br"));
  }
}

export function RichTextView({ value, className }: { value: RichTextDoc; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (box.current) draw(box.current, value);
  }, [value]);
  return <div ref={box} className={cn("rich-text whitespace-break-spaces wrap-break-word", className)} />;
}
