import {
  cleanText,
  type EntitySlug,
  type NoteChoice,
  type NoteChoices,
  noteChoicesMax,
  noteChoicesShown,
  notePreviewLength,
  notePreviewOf,
  noteType,
  readNoteColor,
  readReminder,
  type ReminderState,
} from "@nextrole/shared";
import { desc, ilike, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { queryOf, readLimit } from "../query.js";
import { likePattern } from "../search/store.js";

interface ChoicesParams {
  search?: string;
  limit?: string;
}

const readAhead = notePreviewLength * 2;

export function noteChoiceRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  const title = notes.title as PgColumn;
  const text = notes.bodyText as PgColumn;
  const reminderAt = notes.reminderAt as PgColumn;

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: ChoicesParams }>("/api/notes/choices", { schema: queryOf("search", "limit") }, async (request): Promise<NoteChoices> => {
      const { search = "", limit } = request.query;
      const asked = readLimit(limit, noteChoicesShown, noteChoicesMax);
      const term = cleanText(search);
      const pattern = likePattern(term, { prefix: false });
      const rows = await db
        .select({
          id: notes.id,
          title,
          text: sql<string | null>`left(${text}, ${readAhead})`,
          at: reminderAt,
          timed: notes.reminderTimed as PgColumn,
          repeat: notes.reminderRepeat as PgColumn,
          days: notes.reminderDays as PgColumn,
          anchor: notes.reminderAnchor as PgColumn,
          state: notes.state as PgColumn,
          color: notes.color as PgColumn,
          total: sql<number>`count(*) over ()`.mapWith(Number),
        })
        .from(notes)
        .where(term === "" ? undefined : or(ilike(title, pattern), ilike(text, pattern)))
        .orderBy(desc(notes.pinned as PgColumn), desc(notes.updatedAt), desc(notes.id))
        .limit(asked);
      return {
        notes: rows.map(
          (row): NoteChoice => ({
            id: row.id as string,
            title: row.title as string,
            preview: notePreviewOf(row.text ?? ""),
            reminder: row.at instanceof Date ? readReminder({ at: row.at.toISOString(), timed: row.timed === true, repeat: row.repeat, days: row.days, anchor: row.anchor }) : null,
            state: row.state as ReminderState,
            color: readNoteColor(row.color),
          }),
        ),
        total: rows[0]?.total ?? 0,
      };
    });
  };
}
