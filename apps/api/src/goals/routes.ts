import {
  appliedAt,
  contactType,
  copy,
  daysAfter,
  type GoalCounts,
  type GoalCountsAnswer,
  goalCountsPath,
  hasDirection,
  type InteractionDirection,
  type InteractionKind,
  interactionKinds,
  interactionType,
  isCalendarDay,
  wallInstant,
  weekOf,
} from "@nextrole/shared";
import { and, count, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { Refusal } from "../errors.js";
import { happened, interactionColumns } from "../interactions/happened.js";
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";
import { stageHistories } from "../stage-history/applied.js";
import type { stageHistoryTable } from "../stage-history/table.js";

interface GoalQuery {
  day?: string;
  timeZone?: string;
  weekStart?: string;
}

export function goalRoutes(db: Db, registrations: readonly EntityRegistration[], history: ReturnType<typeof stageHistoryTable>, now: () => Date) {
  const interactions = registrationOf(registrations, interactionType.slug).table;
  const contacts = registrationOf(registrations, contactType.slug).table;
  const { occurredAt, kind, direction } = interactionColumns({ table: interactions });
  const histories = stageHistories(history);
  const isKind = (...kinds: InteractionKind[]) => inArray(kind, kinds);
  const isDirection = (value: InteractionDirection) => eq(direction, value);
  const directed = interactionKinds.values.map(({ value }) => value).filter(hasDirection);

  const tally = (where: SQL | undefined) => sql<number>`(${db.select({ n: count() }).from(interactions).where(where)})`.mapWith(Number);

  async function activityCounts(start: Date, end: Date, at: Date) {
    const inWeek = and(gte(occurredAt, start), lt(occurredAt, end), happened(occurredAt, at));
    const [row] = await db
      .select({
        messagesSent: tally(and(inWeek, isKind("message"), isDirection("outgoing"))),
        callsHeld: tally(and(inWeek, isKind("call", "meeting"))),
        repliesReceived: tally(and(inWeek, isKind(...directed), isDirection("incoming"))),
        peopleAdded: sql<number>`(${db
          .select({ n: count() })
          .from(contacts)
          .where(and(gte(contacts.createdAt, start), lt(contacts.createdAt, end)))})`.mapWith(Number),
      })
      .from(sql`(SELECT 1) AS one`);
    if (!row) throw new Error("the goal counts answered no row");
    return row;
  }

  async function appliedCount(start: Date, end: Date, at: Date) {
    const moved = await db
      .selectDistinct({ id: history.applicationId })
      .from(history)
      .where(and(gte(history.enteredAt, start), lt(history.enteredAt, end)));
    const ids = moved.map((row) => row.id);
    const { entries, stages } = await histories(db, ids, at);
    return ids.filter((id) => {
      const applied = appliedAt(entries.get(id) ?? [], stages);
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
      const at = now();
      const [activities, applied] = await Promise.all([activityCounts(start, end, at), appliedCount(start, end, at)]);
      const counts: GoalCounts = { applied, ...activities };
      return { from, to, counts };
    });
  };
}
