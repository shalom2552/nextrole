import { type EntityRecord, type EntityType, type EntityValues, type FieldOfKind, type RecordSubtitle, recordIdentity } from "@nextrole/shared";
import { and, asc, inArray } from "drizzle-orm";
import type { JournalReader } from "../journal/journal.js";
import { type ListsContext, optionSource } from "../option-lists/parts.js";

function subtitleText({ field, value }: RecordSubtitle, names: ReadonlyMap<string, string>): string | null {
  if (field.kind === "singleOption") return names.get(value as string) ?? null;
  if (field.kind === "multiOption") return [...names].flatMap(([id, name]) => ((value as string[]).includes(id) ? [name] : [])).join(", ") || null;
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

// Every record's second line as text (`recordIdentity`), with one query for the names when it is an option field. The
// one path the api names a record's option subtitle by, so a toast, a mention and a relation picker agree.
export interface Subtitles {
  of: (db: JournalReader, type: EntityType, records: readonly Pick<EntityRecord, "id" | "values">[]) => Promise<Map<string, string | null>>;
  // For values not saved yet, as a label written before its write names them.
  one: (db: JournalReader, type: EntityType, values: EntityValues) => Promise<string | null>;
}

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

  async function namesFor(db: JournalReader, subtitles: readonly (RecordSubtitle | null)[]): Promise<Map<string, string>> {
    const field = subtitles.find((subtitle) => subtitle)?.field;
    if (field?.kind !== "singleOption" && field?.kind !== "multiOption") return new Map();
    return optionNames(db, field, subtitles.flatMap((subtitle) => (subtitle ? [subtitle.value].flat() : [])) as string[]);
  }

  return {
    async of(db, type, records) {
      const found = records.map((record) => [record.id, recordIdentity(type, record).subtitle] as const);
      const names = await namesFor(db, found.map(([, subtitle]) => subtitle));
      return new Map(found.map(([id, subtitle]) => [id, subtitle && subtitleText(subtitle, names)]));
    },

    async one(db, type, values) {
      const { subtitle } = recordIdentity(type, { values });
      return subtitle && subtitleText(subtitle, await namesFor(db, [subtitle]));
    },
  };
}
