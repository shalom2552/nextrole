import {
  appliedAt,
  changeLabel,
  contactType,
  copy,
  daysAfter,
  type GoalCounts,
  type GoalWeek,
  goalTicksPath,
  goalWeekPath,
  handGoalPath,
  handGoalsPath,
  type InteractionDirection,
  type InteractionKind,
  interactionType,
  isCalendarDay,
  organizationType,
  parseHandGoalCreate,
  parseHandGoalPatch,
  wallInstant,
  weekOf,
} from "@nextrole/shared";
import { and, count, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { accepted, Refusal, refusingViolations } from "../errors.js";
import { happened, interactionColumns } from "../interactions/happened.js";
import type { Journal } from "../journal/journal.js";
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";
import { stageHistories } from "../stage-history/applied.js";
import type { stageHistoryTable } from "../stage-history/table.js";
import { taskTicks } from "../tasks/table.js";
import { goalNameViolations, type HandGoalStore } from "./store.js";

interface WeekQuery {
  day?: string;
  timeZone?: string;
  weekStart?: string;
}

interface GoalParams {
  id: string;
}

interface GoalParts {
  registrations: readonly EntityRegistration[];
  history: ReturnType<typeof stageHistoryTable>;
  goals: HandGoalStore;
  journal: Journal;
  now: () => Date;
}

const weekQuery = queryOf("day", "timeZone", "weekStart");

function weekAsked(query: WeekQuery) {
  const { day } = query;
  if (!isCalendarDay(day)) throw new Refusal(400, copy.server.goals.dayError);
  const timeZone = timeZoneOf(query.timeZone);
  const { from, to } = weekOf(day, weekStartIn(query.weekStart));
  const start = new Date(wallInstant(from, 0, timeZone));
  const end = new Date(wallInstant(daysAfter(to, 1), 0, timeZone));
  return { from, to, timeZone, start, end };
}

const goalWords = copy.goals;

export function goalRoutes(db: Db, { registrations, history, goals, journal, now }: GoalParts) {
  const organizations = registrationOf(registrations, organizationType.slug).table;
  const interactions = registrationOf(registrations, interactionType.slug).table;
  const contacts = registrationOf(registrations, contactType.slug).table;
  const { occurredAt, kind, direction } = interactionColumns({ table: interactions });
  const histories = stageHistories(history);
  const isKind = (...kinds: InteractionKind[]) => inArray(kind, kinds);
  const isDirection = (value: InteractionDirection) => eq(direction, value);

  const tally = (where: SQL | undefined) => sql<number>`(${db.select({ n: count() }).from(interactions).where(where)})`.mapWith(Number);

  const createdIn = (table: PgTable & { createdAt: PgColumn }, start: Date, end: Date) =>
    sql<number>`(${db
      .select({ n: count() })
      .from(table)
      .where(and(gte(table.createdAt, start), lt(table.createdAt, end)))})`.mapWith(Number);

  async function activityCounts(start: Date, end: Date, at: Date) {
    const inWeek = and(gte(occurredAt, start), lt(occurredAt, end), happened(occurredAt, at));
    const [row] = await db
      .select({
        messagesSent: tally(and(inWeek, isKind("message"), isDirection("outgoing"))),
        callsHeld: tally(and(inWeek, isKind("call", "meeting"))),
        tasksDone: createdIn(taskTicks, start, end),
        peopleAdded: createdIn(contacts, start, end),
        organizationsAdded: createdIn(organizations, start, end),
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
    app.get<{ Querystring: WeekQuery }>(goalWeekPath, { schema: weekQuery }, async (request): Promise<GoalWeek> => {
      const { from, to, start, end } = weekAsked(request.query);
      const at = now();
      const [activities, applied, hand] = await Promise.all([activityCounts(start, end, at), appliedCount(start, end, at), goals.counted(db, start, end, at)]);
      const counts: GoalCounts = { applied, ...activities };
      return { from, to, counts, hand };
    });

    app.get(handGoalsPath, () => goals.all(db));

    app.post(handGoalsPath, async (request) => {
      const draft = accepted(parseHandGoalCreate(request.body));
      return refusingViolations(goalNameViolations, () => journal.record(changeLabel.added(copy.terms.goal, draft.name), (tx) => goals.create(tx, draft)));
    });

    app.patch<{ Params: GoalParams }>(handGoalPath(":id"), async (request) => {
      const goal = await goals.get(db, request.params.id);
      const patch = accepted(parseHandGoalPatch(request.body));
      const label = patch.name !== undefined && patch.name !== goal.name ? changeLabel.renamed(goal.name, patch.name) : changeLabel.changedFields([goal.name]);
      return refusingViolations(goalNameViolations, () => journal.record(label, (tx) => goals.update(tx, goal.id, patch)));
    });

    app.delete<{ Params: GoalParams }>(handGoalPath(":id"), async (request) => {
      const goal = await goals.get(db, request.params.id);
      return journal.record(changeLabel.deleted(copy.terms.goal, goal.name), (tx) => goals.remove(tx, goal.id));
    });

    app.post<{ Params: GoalParams }>(goalTicksPath(":id"), async (request) => {
      const goal = await goals.get(db, request.params.id);
      return journal.record(goalWords.ticked(goal.name), (tx) => goals.tick(tx, goal.id, now()));
    });

    app.delete<{ Params: GoalParams; Querystring: WeekQuery }>(goalTicksPath(":id"), { schema: weekQuery }, async (request) => {
      const { start, end } = weekAsked(request.query);
      const goal = await goals.get(db, request.params.id);
      return journal.record(goalWords.unticked(goal.name), (tx) => goals.untick(tx, goal.id, start, end, now()));
    });
  };
}
