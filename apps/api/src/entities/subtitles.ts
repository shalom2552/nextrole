import { type EntityRecord, type EntityType, type EntityValues, type RecordSubtitle, readDayTime, recordIdentity, whenText } from "@nextrole/shared";
import type { JournalReader } from "../journal/journal.js";
import { type ListsContext, optionNames } from "../option-lists/parts.js";

function subtitleText({ field, value }: RecordSubtitle, names: ReadonlyMap<string, string>): string | null {
  if (field.kind === "singleOption") return names.get(value as string) ?? null;
  if (field.kind === "multiOption") return [...names].flatMap(([id, name]) => ((value as string[]).includes(id) ? [name] : [])).join(", ") || null;
  if (field.kind === "reminder") {
    const when = readDayTime(value);
    return when && whenText(when);
  }
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

export interface Subtitles {
  of: (db: JournalReader, type: EntityType, records: readonly Pick<EntityRecord, "id" | "values">[]) => Promise<Map<string, string | null>>;
  one: (db: JournalReader, type: EntityType, values: EntityValues) => Promise<string | null>;
}

export function createSubtitles({ lists }: ListsContext): Subtitles {
  async function namesFor(db: JournalReader, subtitles: readonly (RecordSubtitle | null)[]): Promise<Map<string, string>> {
    const field = subtitles.find((subtitle) => subtitle)?.field;
    if (field?.kind !== "singleOption" && field?.kind !== "multiOption") return new Map();
    return optionNames(db, lists, field.list, subtitles.flatMap((subtitle) => (subtitle ? [subtitle.value].flat() : [])) as string[]);
  }

  return {
    async of(db, type, records) {
      const found = records.map((record) => [record.id, recordIdentity(type, record).subtitle] as const);
      const names = await namesFor(
        db,
        found.map(([, subtitle]) => subtitle),
      );
      return new Map(found.map(([id, subtitle]) => [id, subtitle && subtitleText(subtitle, names)]));
    },

    async one(db, type, values) {
      const { subtitle } = recordIdentity(type, { values });
      return subtitle && subtitleText(subtitle, await namesFor(db, [subtitle]));
    },
  };
}
