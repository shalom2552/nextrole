import { copy } from "../copy/index.js";
import { getSchema, getTextSerializersFromSchema, isNodeEmpty, type JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { isAllowedUri } from "@tiptap/extension-link";
import Mention from "@tiptap/extension-mention";
import StarterKit from "@tiptap/starter-kit";
import { fail, isRecord, ok, type ParseResult, storableText } from "../parse.js";
import { linkableTypeOf } from "../registry.js";

// The one TipTap extension list behind every rich-text field: the web editor and api validation both use it.
export const richTextExtensions = [
  StarterKit,
  Mention.extend({
    addAttributes() {
      return { ...this.parent?.(), type: { default: null } };
    },
  }),
];

const schema = getSchema(richTextExtensions);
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

// The schema checks structure only; attrs are checked here so a stored document never holds a script URL or a
// mention of something that is not a record.
function hasUnsafeNode(doc: ProseMirrorNode): boolean {
  let unsafe = false;
  doc.descendants((node) => {
    if (isUnsafeNode(node)) unsafe = true;
    return !unsafe;
  });
  return unsafe;
}

const onlyNul = (node: unknown) =>
  isRecord(node) && node.type === "text" && typeof node.text === "string" && node.text !== "" && storableText(node.text) === "";

// Every string in the document is made storable (`storableText`); a text node that held only NUL goes, since the
// schema refuses an empty one.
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

// One line per paragraph, heading or list item, so search never joins words across blocks.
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

// `label` names the field in the message. Null and empty documents read as no notes.
export function parseRichText(label: string, input: unknown): ParseResult<RichText | null> {
  if (input === null) return ok(null);
  const node = documentNode(input);
  if (!node) return fail(copy.server.richTextError(label));
  if (isNodeEmpty(node)) return ok(null);
  return ok({ doc: node.toJSON(), text: plainText(node) });
}

// Reads a document already accepted by parseRichText.
export function mentionTargets(doc: RichTextDoc): { type: string; id: string }[] {
  const targets = new Map<string, { type: string; id: string }>();
  schema.nodeFromJSON(doc).descendants((node) => {
    if (node.type.name === "mention" && !targets.has(node.attrs.id)) {
      targets.set(node.attrs.id, { type: node.attrs.type, id: node.attrs.id });
    }
  });
  return [...targets.values()];
}
