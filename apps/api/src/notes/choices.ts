import { cleanText, type NoteChoice, type NoteChoices, noteBodyOf, noteChoicesMax, noteChoicesShown, readNoteColor, type ReminderState } from "@nextrole/shared";
import { and, asc, desc, ilike, not, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "../entities/registration.js";
import type { Relations } from "../entities/relations.js";
import { live } from "../entities/table.js";
import { queryOf, readLimit } from "../query.js";
import { currentMentions } from "../mentions/labels.js";
import { likePattern } from "../search/store.js";
import { noteReminder } from "./reminders.js";

interface ChoicesParams {
  search?: string;
  limit?: string;
}

export function noteChoiceRoutes(db: Db, registrations: readonly EntityRegistration[], relations: Relations) {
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
      const current = await currentMentions(
        db,
        relations,
        rows.flatMap((row) => row.body ?? []),
      );
      return {
        notes: rows.map(
          (row): NoteChoice => ({
            id: row.id as string,
            title: row.title as string,
            reminder: read(row),
            state: row.state as ReminderState,
            color: readNoteColor(row.color),
            body: row.body && current(row.body),
            createdAt: (row.createdAt as Date).toISOString(),
            updatedAt: (row.updatedAt as Date).toISOString(),
          }),
        ),
        total: (reminders[0]?.total ?? 0) + (others[0]?.total ?? 0),
      };
    });
  };
}
