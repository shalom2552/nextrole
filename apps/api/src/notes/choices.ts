import {
  cleanText,
  copy,
  type EntitySlug,
  type NoteChoice,
  type NoteChoices,
  noteChoicesMax,
  noteChoicesShown,
  notePreviewLength,
  notePreviewOf,
  noteType,
  type ReminderState,
  type Repeat,
} from "@nextrole/shared";
import { desc, ilike, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { queryOf } from "../query.js";

interface ChoicesParams {
  search?: string;
  limit?: string;
}

const readAhead = notePreviewLength * 2;

const likeAnywhere = (term: string) => `%${term.replace(/[\\%_]/g, "\\$&")}%`;

export function noteChoiceRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  const title = notes.title as PgColumn;
  const text = notes.bodyText as PgColumn;
  const reminderAt = notes.reminderAt as PgColumn;

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: ChoicesParams }>("/api/notes/choices", { schema: queryOf("search", "limit") }, async (request, reply): Promise<NoteChoices> => {
      const { search = "", limit } = request.query;
      const asked = limit === undefined ? noteChoicesShown : /^\d+$/.test(limit) ? Number(limit) : 0;
      if (asked < 1) return reply.code(400).send({ message: copy.server.search.limitError });
      const term = cleanText(search);
      const pattern = likeAnywhere(term);
      const rows = await db
        .select({
          id: notes.id,
          title,
          text: sql<string | null>`left(${text}, ${readAhead})`,
          at: reminderAt,
          timed: notes.reminderTimed as PgColumn,
          repeat: notes.repeat as PgColumn,
          state: notes.state as PgColumn,
          total: sql<number>`count(*) over ()`.mapWith(Number),
        })
        .from(notes)
        .where(term === "" ? undefined : or(ilike(title, pattern), ilike(text, pattern)))
        .orderBy(desc(notes.updatedAt), desc(notes.id))
        .limit(Math.min(asked, noteChoicesMax));
      return {
        notes: rows.map(
          (row): NoteChoice => ({
            id: row.id as string,
            title: row.title as string,
            preview: notePreviewOf(row.text ?? ""),
            reminder: row.at instanceof Date ? { at: row.at.toISOString(), timed: row.timed === true } : null,
            repeat: row.repeat as Repeat,
            state: row.state as ReminderState,
          }),
        ),
        total: rows[0]?.total ?? 0,
      };
    });
  };
}
