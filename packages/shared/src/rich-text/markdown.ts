import { Extension, type JSONContent } from "@tiptap/core";
import { isAllowedUri } from "@tiptap/extension-link";
import { MarkdownManager } from "@tiptap/markdown";
import { copy } from "../copy/index.js";
import { parseRichText, type RichTextDoc, richTextExtensions, richTextSchema } from "./rich-text.js";

function plainParagraphs(raw: string, helpers: { createNode: (type: string, attrs?: Record<string, unknown>, content?: JSONContent[]) => JSONContent; createTextNode: (text: string) => JSONContent }) {
  return raw
    .trimEnd()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => helpers.createNode("paragraph", undefined, [helpers.createTextNode(line)]));
}

function plainBlock(tokenName: string) {
  return Extension.create({
    name: `plain_${tokenName}`,
    markdownTokenName: tokenName,
    parseMarkdown: (token, helpers) => plainParagraphs(token.raw ?? "", helpers),
  });
}

function plainInline(tokenName: string) {
  return Extension.create({
    name: `plain_${tokenName}`,
    markdownTokenName: tokenName,
    parseMarkdown: (token, helpers) => helpers.createTextNode(token.raw ?? ""),
  });
}

const plainHtml = Extension.create({
  name: "plain_html",
  markdownTokenName: "html",
  parseMarkdown: (token, helpers) => {
    const raw = token.raw ?? "";
    if (!token.block) return helpers.createTextNode(raw);
    return plainParagraphs(raw, helpers);
  },
});

const plainFallbacks = [plainBlock("table"), plainHtml, plainInline("image")];

const manager = new MarkdownManager({
  extensions: [...richTextExtensions, ...plainFallbacks],
});

const blockTypes = new Set(
  Object.values(richTextSchema.nodes)
    .filter((node) => node.isBlock)
    .map((node) => node.name),
);

function sanitizeNode(node: JSONContent): JSONContent {
  const marks = node.marks?.filter((mark) => !(mark.type === "link" && !isAllowedUri(typeof mark.attrs?.href === "string" ? mark.attrs.href : undefined)));
  const content = node.content?.map(sanitizeNode);
  return {
    ...node,
    ...(marks ? (marks.length > 0 ? { marks } : { marks: undefined }) : {}),
    ...(content ? { content } : {}),
  };
}

function wrapTopLevelInline(nodes: readonly JSONContent[]): JSONContent[] {
  const out: JSONContent[] = [];
  let inline: JSONContent[] = [];
  const flush = () => {
    if (inline.length > 0) {
      out.push({ type: "paragraph", content: inline });
      inline = [];
    }
  };
  for (const node of nodes) {
    if (node.type && blockTypes.has(node.type)) {
      flush();
      out.push(node);
    } else {
      inline.push(node);
    }
  }
  flush();
  return out;
}

export function markdownToRichText(markdown: string): RichTextDoc | null {
  if (markdown.trim() === "") return null;
  const raw = manager.parse(markdown);
  const content = wrapTopLevelInline((raw.content ?? []).map(sanitizeNode));
  const candidate: RichTextDoc = { type: "doc", content: content.length > 0 ? content : [{ type: "paragraph" }] };
  const parsed = parseRichText(copy.terms.note.title.many, candidate);
  if (parsed.ok) return parsed.value?.doc ?? null;
  const fallback: RichTextDoc = {
    type: "doc",
    content: markdown.split(/\r?\n/).map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })),
  };
  const safe = parseRichText(copy.terms.note.title.many, fallback);
  return safe.ok ? (safe.value?.doc ?? null) : null;
}

export function richTextToMarkdown(doc: RichTextDoc | null): string {
  if (!doc) return "";
  return manager.serialize(doc).trimEnd();
}
