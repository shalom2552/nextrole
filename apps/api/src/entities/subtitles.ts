import { type EntityRecord, type FieldOfKind, type RecordSubtitle, recordIdentity } from "@nextrole/shared";
import { and, asc, inArray } from "drizzle-orm";
import type { JournalReader } from "../journal/journal.js";
import { type ListsContext, optionSource } from "../option-lists/parts.js";
import type { EntityStore } from "./store.js";

function subtitleText({ field, value }: RecordSubtitle, names: ReadonlyMap<string, string>): string | null {
  if (field.kind === "singleOption") return names.get(value as string) ?? null;
  if (field.kind === "multiOption") return [...names].flatMap(([id, name]) => ((value as string[]).includes(id) ? [name] : [])).join(", ") || null;
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

export type Subtitles = (db: JournalReader, store: EntityStore, records: readonly EntityRecord[]) => Promise<Map<string, string | null>>;

// Every record's second line as text (`recordIdentity`), with one query for the names when it is an option field.
export function createSubtitles({ lists }: ListsContext): Subtitles {
  async function optionNames(db: JournalReader, field: FieldOfKind<"singleOption" | "multiOption">, ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const { table: options, scope } = optionSource(lists, field.list);
    const rows = await db
      .select({ id: options.id, name: options.name })
      .from(options)
      .where(and(inArray(options.id, [...new Set(ids)]), scope))
      .orderBy(asc(options.position), asc(options.name));
    return new Map(rows.map((row) => [row.id as string, row.name as string]));
  }

  return async (db, store, records) => {
    const found = records.map((record) => [record.id, recordIdentity(store.type, record).subtitle] as const);
    const field = found.find(([, subtitle]) => subtitle)?.[1]?.field;
    const picked = found.flatMap(([, subtitle]) => (subtitle ? [subtitle.value].flat() : [])) as string[];
    const names = field?.kind === "singleOption" || field?.kind === "multiOption" ? await optionNames(db, field, picked) : new Map<string, string>();
    return new Map(found.map(([id, subtitle]) => [id, subtitle && subtitleText(subtitle, names)]));
  };
}
