import { copy } from "../copy/index.js";
import { getSchema, getTextSerializersFromSchema, isNodeEmpty, type JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { isAllowedUri } from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import Mention from "@tiptap/extension-mention";
import StarterKit from "@tiptap/starter-kit";
import { fail, isRecord, ok, type ParseResult, storableText } from "../parse.js";
import { linkableTypeOf } from "../registry.js";

const taskItem = TaskItem.configure({ nested: true });

const storedMention = Mention.extend({
  addAttributes() {
    return { ...this.parent?.(), type: { default: null } };
  },
  renderMarkdown: (node) => `@${node.attrs?.label ?? ""}`,
  parseMarkdown: (token, helpers) => helpers.createTextNode(token.raw ?? ""),
});

export const richTextExtensions = [
  StarterKit.configure({ link: { markdownLinks: true, openOnClick: false } }),
  TaskList,
  taskItem,
  storedMention.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        gone: {
          default: false,
          parseHTML: (element) => element.hasAttribute("data-gone"),
          renderHTML: (attributes) => (attributes.gone ? { "data-gone": "" } : {}),
        },
      };
    },
  }),
];

export const richTextSchema = getSchema([StarterKit, TaskList, taskItem, storedMention]);
const schema = richTextSchema;
const textSerializers = getTextSerializersFromSchema(schema);

export type RichTextDoc = JSONContent;

export interface RichText {
  doc: RichTextDoc;
  text: string;
}

function isFilled(value: unknown): boolean {
  return typeof value === "string" && value !== "";
}

function isUnsafeNode(node: ProseMirrorNode): boolean {
  if (node.marks.some((mark) => mark.type.name === "link" && !isAllowedUri(mark.attrs.href))) return true;
  if (node.type.name !== "mention") return false;
  return linkableTypeOf(node.attrs.type) === undefined || !isFilled(node.attrs.id) || !isFilled(node.attrs.label);
}

function hasUnsafeNode(doc: ProseMirrorNode): boolean {
  let unsafe = false;
  doc.descendants((node) => {
    if (isUnsafeNode(node)) unsafe = true;
    return !unsafe;
  });
  return unsafe;
}

const onlyNul = (node: unknown) => isRecord(node) && node.type === "text" && typeof node.text === "string" && node.text !== "" && storableText(node.text) === "";

function storable(input: unknown): unknown {
  if (typeof input === "string") return storableText(input);
  if (Array.isArray(input)) return input.flatMap((item) => (onlyNul(item) ? [] : [storable(item)]));
  if (isRecord(input)) return Object.fromEntries(Object.entries(input).map(([key, value]) => [storableText(key), storable(value)]));
  return input;
}

function documentNode(input: unknown): ProseMirrorNode | null {
  if (!isRecord(input)) return null;
  try {
    const node = schema.nodeFromJSON(storable(input));
    if (node.type !== schema.topNodeType) return null;
    node.check();
    return hasUnsafeNode(node) ? null : node;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function plainText(doc: ProseMirrorNode): string {
  const range = { from: 0, to: doc.content.size };
  let text = "";
  let started = false;
  doc.descendants((node, pos, parent, index) => {
    if (node.isTextblock) {
      if (started) text += "\n";
      started = true;
    }
    const serializer = textSerializers[node.type.name];
    if (serializer && parent) {
      text += serializer({ node, pos, parent, index, range });
      return false;
    }
    if (node.isText) text += node.text;
    return true;
  });
  return text;
}

export function parseRichText(label: string, input: unknown): ParseResult<RichText | null> {
  if (input === null) return ok(null);
  const node = documentNode(input);
  if (!node) return fail(copy.server.richTextError(label));
  if (isNodeEmpty(node)) return ok(null);
  return ok({ doc: node.toJSON(), text: plainText(node) });
}

const canonical = (input: unknown) => JSON.stringify(documentNode(input)?.toJSON() ?? null);

export const sameRichText = (a: unknown, b: unknown) => canonical(a) === canonical(b);

export function richTextFirstLine(input: unknown): string {
  const node = documentNode(input);
  if (!node) return "";
  for (const line of plainText(node).split("\n")) {
    const trimmed = line.trim();
    if (trimmed !== "") return trimmed;
  }
  return "";
}

export function richTextExcerpt(input: RichTextDoc, chars: number, blocks: number): RichTextDoc {
  const doc = schema.nodeFromJSON(input);
  let left = chars;
  let count = 0;
  let end: number | null = null;
  let lastEnd = 0;
  doc.descendants((node, pos) => {
    if (end !== null) return false;
    if (node.isTextblock) {
      count += 1;
      if (count > blocks) {
        end = lastEnd;
        return false;
      }
      lastEnd = pos + node.nodeSize - 1;
    }
    if (node.isText && node.text) {
      if (node.text.length > left) end = pos + left;
      else left -= node.text.length;
    }
    return true;
  });
  return end === null ? input : doc.cut(0, end).toJSON();
}

export function withMentionLabels(doc: RichTextDoc, labelOf: (id: string) => string | undefined): RichTextDoc {
  if (doc.type === "mention" && typeof doc.attrs?.id === "string") {
    const label = labelOf(doc.attrs.id);
    const { gone, ...attrs } = doc.attrs;
    if (label === undefined) return gone === true ? doc : { ...doc, attrs: { ...attrs, gone: true } };
    return label === attrs.label && gone === undefined ? doc : { ...doc, attrs: { ...attrs, label } };
  }
  if (!doc.content) return doc;
  const content = doc.content.map((child) => withMentionLabels(child, labelOf));
  return content.every((child, index) => child === doc.content?.[index]) ? doc : { ...doc, content };
}

export function mentionTargets(doc: RichTextDoc): { type: string; id: string }[] {
  const targets = new Map<string, { type: string; id: string }>();
  const walk = (node: RichTextDoc) => {
    const id = node.attrs?.id;
    if (node.type === "mention" && typeof id === "string" && !targets.has(id)) targets.set(id, { type: node.attrs?.type, id });
    node.content?.forEach(walk);
  };
  walk(doc);
  return [...targets.values()];
}
