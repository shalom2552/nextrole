import { type AnyExtension, Extension, type JSONContent, type MarkdownParseHelpers } from "@tiptap/core";
import { isAllowedUri } from "@tiptap/extension-link";
import { MarkdownManager } from "@tiptap/markdown";
import { copy } from "../copy/index.js";
import { parseRichText, type RichTextDoc, richTextExtensions, richTextSchema } from "./rich-text.js";

const linesOf = (raw: string) => raw.trimEnd().split(/\r?\n/).filter(Boolean);

function plainParagraphs(raw: string, helpers: MarkdownParseHelpers) {
  return linesOf(raw).map((line) => helpers.createNode("paragraph", undefined, [helpers.createTextNode(line)]));
}

const plainTable = Extension.create({
  name: "plain_table",
  markdownTokenName: "table",
  parseMarkdown: (token, helpers) => {
    const lines = linesOf(token.raw ?? "").map((line) => (helpers.tokenizeInline ? helpers.parseInline(helpers.tokenizeInline(line)) : [helpers.createTextNode(line)]));
    return helpers.createNode(
      "paragraph",
      undefined,
      lines.flatMap((line, index) => (index === 0 ? line : [helpers.createNode("hardBreak"), ...line])),
    );
  },
});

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

const plainFallbacks = [plainTable, plainHtml, plainInline("image")];

const fenceFor = (code: string) => "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([run]) => run.length + 1)));

const withLongFences = (extension: AnyExtension) =>
  extension.name === "codeBlock"
    ? extension.extend({
        renderMarkdown: (node: JSONContent) => {
          const code = (node.content ?? []).map((child) => child.text ?? "").join("");
          const fence = fenceFor(code);
          return `${fence}${node.attrs?.language ?? ""}\n${code}\n${fence}`;
        },
      })
    : extension;

const markdownExtensions = richTextExtensions.map((extension: AnyExtension) =>
  extension.name === "starterKit"
    ? extension.extend({
        addExtensions() {
          return (this.parent?.() ?? []).map(withLongFences);
        },
      })
    : extension,
);

const manager = new MarkdownManager({
  extensions: [...markdownExtensions, ...plainFallbacks],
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

function joinLines(node: JSONContent): JSONContent {
  if (node.type === "codeBlock") return node;
  if (node.text !== undefined) return { ...node, text: node.text.replace(/[ \t]*\n[ \t]*/g, " ") };
  return node.content ? { ...node, content: node.content.map(joinLines) } : node;
}

export function markdownToRichText(markdown: string, { joinsLines = false } = {}): RichTextDoc | null {
  if (markdown.trim() === "") return null;
  const raw = manager.parse(markdown);
  const nodes = wrapTopLevelInline((raw.content ?? []).map(sanitizeNode));
  const content = joinsLines ? nodes.map(joinLines) : nodes;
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

const special = "\\`*_[]~&<>";
const literalBase = 0xfdd0;
const literal = (text: string) => text.replace(/[\\`*_[\]~&<>]/g, (char) => String.fromCharCode(literalBase + special.indexOf(char)));
const restoreLiterals = (markdown: string) => markdown.replace(/[\ufdd0-\ufdd9]/g, (char) => special.charAt(char.charCodeAt(0) - literalBase));

const escapeInline = (text: string) => text.replace(/&(?=#?\w+;)|<(?=[a-z/!?])/gi, (char) => literal(`\\${char}`)).replace(/[&<>]|(?<=[\p{L}\p{N}])_(?=[\p{L}\p{N}])/gu, literal);

const escapeLineStart = (text: string) =>
  text.replace(/^(\s*)(?:(?:[-+]|#{1,6})(?=\s|$)|>|-{2,}(?=\s*$)|=+(?=\s*$)|(\d{1,9})(?=[.)](?:\s|$)))/, (found: string, space: string, number?: string) =>
    number ? `${found}${literal("\\")}` : `${space}${literal(`\\${found.slice(space.length)}`)}`,
  );

function isBareLink(node: JSONContent, previous: JSONContent | undefined, next: JSONContent | undefined): boolean {
  const [mark, ...others] = node.marks ?? [];
  if (mark?.type !== "link" || others.length > 0 || mark.attrs?.title || mark.attrs?.href !== node.text) return false;
  const apart = (sibling: JSONContent | undefined, edge: RegExp) => !sibling || sibling.type === "hardBreak" || (sibling.text !== undefined && edge.test(sibling.text));
  return /^https?:\/\/[^\s<>]*[\w/]$/.test(node.text ?? "") && apart(previous, /\s$/) && apart(next, /^\s/);
}

function escapeLines(node: JSONContent): JSONContent {
  const oneLine = node.type === "heading";
  const children = node.content ?? [];
  let starts = !oneLine;
  const content = children.flatMap((child, index): JSONContent[] => {
    if (child.type === "hardBreak") {
      starts = !oneLine;
      return oneLine ? [{ type: "text", text: " " }] : [child];
    }
    const atStart = starts;
    starts = false;
    if (child.text === undefined || child.marks?.some((mark) => mark.type === "code")) return [child];
    if (isBareLink(child, children[index - 1], children[index + 1])) return [{ type: "text", text: literal(child.text) }];
    if (oneLine) return [{ ...child, text: escapeInline(child.text.replaceAll("\n", " ")) }];
    return child.text.split("\n").flatMap((line, at): JSONContent[] => {
      const written = escapeInline(atStart || at > 0 ? escapeLineStart(line) : line);
      return [...(at > 0 ? [{ type: "hardBreak" }] : []), ...(written === "" ? [] : [{ ...child, text: written }])];
    });
  });
  return { ...node, content };
}

function escapeForMarkdown(node: JSONContent): JSONContent {
  if (!node.content || node.type === "codeBlock") return node;
  if (node.type === "paragraph" || node.type === "heading") return escapeLines(node);
  return { ...node, content: node.content.map(escapeForMarkdown) };
}

export function richTextToMarkdown(doc: RichTextDoc | null): string {
  if (!doc) return "";
  return restoreLiterals(manager.serialize(escapeForMarkdown(doc))).trimEnd();
}
