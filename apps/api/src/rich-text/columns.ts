import type { RichText, RichTextDoc } from "@jobtracker/shared";
import { jsonb, text } from "drizzle-orm/pg-core";
import { snakeCase } from "../db/columns.js";

// A rich-text field is two columns: the editor document under its key, and the plain text derived from it
// under `<key>Text`, which search reads (decisions D31).
export type RichTextTextKey<Key extends string> = `${Key}Text`;

export function richTextTextKey<const Key extends string>(key: Key): RichTextTextKey<Key> {
  return `${key}Text`;
}

const docColumn = (name: string) => jsonb(name).$type<RichTextDoc>();
const textColumn = (name: string) => text(name);

export type RichTextColumns<Key extends string> = Record<Key, ReturnType<typeof docColumn>> &
  Record<RichTextTextKey<Key>, ReturnType<typeof textColumn>>;

export function richTextColumns<const Key extends string>(key: Key): RichTextColumns<Key> {
  const name = snakeCase(key);
  return { [key]: docColumn(name), [richTextTextKey(key)]: textColumn(`${name}_text`) } as RichTextColumns<Key>;
}

export type RichTextValues<Key extends string> = Record<Key, RichTextDoc | null> & Record<RichTextTextKey<Key>, string | null>;

// Both columns for a value from `parseRichText`, so they are always written together.
export function richTextValues<const Key extends string>(key: Key, value: RichText | null): RichTextValues<Key> {
  return { [key]: value?.doc ?? null, [richTextTextKey(key)]: value?.text ?? null } as RichTextValues<Key>;
}
