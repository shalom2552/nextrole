import {
  appliedAt,
  contactType,
  copy,
  daysAfter,
  type GoalCounts,
  type GoalCountsAnswer,
  goalCountsPath,
  interactionType,
  isCalendarDay,
  type StageHistoryEntry,
  stagesList,
  wallInstant,
  weekOf,
} from "@nextrole/shared";
import { and, count, eq, gte, inArray, lt, ne, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { Refusal } from "../errors.js";
import { happened, interactionColumns } from "../interactions/happened.js";
import { stages } from "../option-lists/parts.js";
import { optionOf } from "../option-lists/table.js";
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";
import { toEntry } from "../stage-history/applied.js";
import type { stageHistoryTable } from "../stage-history/table.js";

interface GoalQuery {
  day?: string;
  timeZone?: string;
  weekStart?: string;
}

export function goalRoutes(db: Db, registrations: readonly EntityRegistration[], history: ReturnType<typeof stageHistoryTable>, now: () => Date) {
  const interactions = registrationOf(registrations, interactionType.slug).table;
  const contacts = registrationOf(registrations, contactType.slug).table;
  const { occurredAt } = interactionColumns({ table: interactions });
  const { kind, direction } = interactions as typeof interactions & { kind: PgColumn; direction: PgColumn };

  const tally = (where: SQL | undefined) => sql<number>`(${db.select({ n: count() }).from(interactions).where(where)})`.mapWith(Number);

  async function activityCounts(start: Date, end: Date, at: Date) {
    const inWeek = and(gte(occurredAt, start), lt(occurredAt, end), happened(occurredAt, at));
    const [row] = await db
      .select({
        messagesSent: tally(and(inWeek, eq(kind, "message"), eq(direction, "outgoing"))),
        callsHeld: tally(and(inWeek, inArray(kind, ["call", "meeting"]))),
        repliesReceived: tally(and(inWeek, ne(kind, "meeting"), eq(direction, "incoming"))),
        peopleAdded: sql<number>`(${db
          .select({ n: count() })
          .from(contacts)
          .where(and(gte(contacts.createdAt, start), lt(contacts.createdAt, end)))})`.mapWith(Number),
      })
      .from(sql`(SELECT 1) AS one`);
    if (!row) throw new Error("the goal counts answered no row");
    return row;
  }

  async function appliedCount(start: Date, end: Date) {
    const movedInWeek = db
      .select({ id: history.applicationId })
      .from(history)
      .where(and(gte(history.enteredAt, start), lt(history.enteredAt, end)));
    const [entries, options] = await Promise.all([
      db.select({ id: history.id, applicationId: history.applicationId, stageId: history.stageId, enteredAt: history.enteredAt }).from(history).where(inArray(history.applicationId, movedInWeek)),
      db.select().from(stages),
    ]);
    const byApplication = new Map<string, StageHistoryEntry[]>();
    for (const { applicationId, ...entry } of entries) {
      const own = byApplication.get(applicationId) ?? [];
      own.push(toEntry(entry));
      byApplication.set(applicationId, own);
    }
    const named = options.map((row) => optionOf(stagesList, row));
    return [...byApplication.values()].filter((own) => {
      const applied = appliedAt(own, named);
      return applied !== null && Date.parse(applied) >= start.getTime() && Date.parse(applied) < end.getTime();
    }).length;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: GoalQuery }>(goalCountsPath, { schema: queryOf("day", "timeZone", "weekStart") }, async (request): Promise<GoalCountsAnswer> => {
      const { day } = request.query;
      if (!isCalendarDay(day)) throw new Refusal(400, copy.server.goals.dayError);
      const timeZone = timeZoneOf(request.query.timeZone);
      const { from, to } = weekOf(day, weekStartIn(request.query.weekStart));
      const start = new Date(wallInstant(from, 0, timeZone));
      const end = new Date(wallInstant(daysAfter(to, 1), 0, timeZone));
      const [activities, applied] = await Promise.all([activityCounts(start, end, now()), appliedCount(start, end)]);
      const counts: GoalCounts = { applied, ...activities };
      return { from, to, counts };
    });
  };
}
