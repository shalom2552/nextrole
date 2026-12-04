import {
  cleanText,
  mentionTargets,
  type NoteChoice,
  type NoteChoices,
  noteBodyOf,
  noteChoicesMax,
  noteChoicesShown,
  type RichTextDoc,
  readNoteColor,
  type ReminderState,
  recordIdentity,
  withMentionLabels,
} from "@nextrole/shared";
import { and, asc, desc, ilike, not, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import type { Subtitles } from "../entities/subtitles.js";
import { live } from "../entities/table.js";
import { queryOf, readLimit } from "../query.js";
import { likePattern } from "../search/store.js";
import { noteReminder } from "./reminders.js";

interface ChoicesParams {
  search?: string;
  limit?: string;
}

interface Labels {
  stores: readonly EntityStore[];
  subtitles: Subtitles;
}

async function currentLabels(db: Db, { stores, subtitles }: Labels, docs: readonly RichTextDoc[]): Promise<Map<string, string>> {
  const targets = docs.flatMap(mentionTargets);
  const labels = new Map<string, string>();
  for (const store of stores) {
    const { type } = store;
    const ids = [...new Set(targets.filter((target) => target.type === type.slug).map((target) => target.id))];
    if (ids.length === 0) continue;
    const records = await store.getMany(db, ids, []);
    const subtitleOf = await subtitles.of(db, type, records);
    for (const record of records) labels.set(record.id, recordIdentity(type, { ...record, subtitleText: subtitleOf.get(record.id) ?? null }).oneLine);
  }
  return labels;
}

export function noteChoiceRoutes(db: Db, registrations: readonly EntityRegistration[], labels: Labels) {
  const { notes, at, open, done, columns, read } = noteReminder(registrations);
  const title = notes.title as PgColumn;
  const text = notes.bodyText as PgColumn;
  const fields = {
    id: notes.id,
    title,
    ...columns,
    state: notes.state as PgColumn,
    color: notes.color as PgColumn,
    body: notes.body as PgColumn,
    createdAt: notes.createdAt,
    updatedAt: notes.updatedAt,
    total: sql<number>`count(*) over ()`.mapWith(Number),
  };

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: ChoicesParams }>("/api/notes/choices", { schema: queryOf("search", "limit") }, async (request): Promise<NoteChoices> => {
      const { search = "", limit } = request.query;
      const asked = readLimit(limit, noteChoicesShown, noteChoicesMax);
      const term = cleanText(search);
      const pattern = likePattern(term, { prefix: false });
      const matching = and(live(notes), term === "" ? undefined : or(ilike(title, pattern), ilike(text, pattern))) as SQL;
      const reminders = await db.select(fields).from(notes).where(and(matching, open)).orderBy(asc(at)).limit(noteChoicesMax);
      const others = await db
        .select(fields)
        .from(notes)
        .where(and(matching, not(open)))
        .orderBy(asc(done), desc(notes.pinned as PgColumn), desc(notes.updatedAt), desc(notes.id))
        .limit(asked);
      const rows = [...reminders, ...others].map((row) => ({ ...row, body: noteBodyOf(row.body) }));
      const named = await currentLabels(db, labels, rows.flatMap((row) => row.body ?? []));
      return {
        notes: rows.map(
          (row): NoteChoice => ({
            id: row.id as string,
            title: row.title as string,
            reminder: read(row),
            state: row.state as ReminderState,
            color: readNoteColor(row.color),
            body: row.body && withMentionLabels(row.body, (id) => named.get(id)),
            createdAt: (row.createdAt as Date).toISOString(),
            updatedAt: (row.updatedAt as Date).toISOString(),
          }),
        ),
        total: (reminders[0]?.total ?? 0) + (others[0]?.total ?? 0),
      };
    });
  };
}
