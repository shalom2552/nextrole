import {
  cleanText,
  type NoteChoice,
  type NoteChoices,
  noteChoicesMax,
  noteChoicesShown,
  noteBodyOf,
  notePreviewLength,
  notePreviewOf,
  readNoteColor,
  type ReminderState,
  type Repeat,
} from "@nextrole/shared";
import { and, asc, desc, ilike, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "../entities/registration.js";
import { queryOf, readLimit } from "../query.js";
import { likePattern } from "../search/store.js";
import { noteReminder } from "./reminders.js";
import { live } from "../entities/table.js";

interface ChoicesParams {
  search?: string;
  limit?: string;
}

const readAhead = notePreviewLength * 2;

export function noteChoiceRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const { notes, at, repeat, columns, read } = noteReminder(registrations);
  const title = notes.title as PgColumn;
  const text = notes.bodyText as PgColumn;
  const done = sql`coalesce(${at} is not null and ${repeat} = ${"never" satisfies Repeat} and ${notes.state as PgColumn} = ${"done" satisfies ReminderState}, false)`;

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
          ...columns,
          state: notes.state as PgColumn,
          color: notes.color as PgColumn,
          body: notes.body as PgColumn,
          createdAt: notes.createdAt,
          updatedAt: notes.updatedAt,
          total: sql<number>`count(*) over ()`.mapWith(Number),
        })
        .from(notes)
        .where(and(live(notes), term === "" ? undefined : or(ilike(title, pattern), ilike(text, pattern))))
        .orderBy(asc(done), desc(notes.pinned as PgColumn), desc(notes.updatedAt), desc(notes.id))
        .limit(asked);
      return {
        notes: rows.map(
          (row): NoteChoice => ({
            id: row.id as string,
            title: row.title as string,
            preview: notePreviewOf(row.text ?? ""),
            reminder: read(row),
            state: row.state as ReminderState,
            color: readNoteColor(row.color),
            body: noteBodyOf(row.body),
            createdAt: (row.createdAt as Date).toISOString(),
            updatedAt: (row.updatedAt as Date).toISOString(),
          }),
        ),
        total: rows[0]?.total ?? 0,
      };
    });
  };
}
