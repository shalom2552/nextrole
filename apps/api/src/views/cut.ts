import {
  applyListState,
  type ChosenRecords,
  copy,
  cutListResult,
  isBuiltInList,
  isCalendarDay,
  isTimeZone,
  isUuid,
  type ListContext,
  type ListField,
  type ListState,
  linkedRecordsOf,
  listFieldsOf,
  optionListDefinition,
  optionListRefsOf,
  type ResolvedEntityType,
  resolveListState,
  showChoices,
  soonestFollowUp,
  userListDefinition,
  type ViewCut,
  viewGone,
  viewState,
  withChosen,
} from "@nextrole/shared";
import { asc, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { inBatches } from "../db/batches.js";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { Refusal } from "../errors.js";
import { apiOptionListParts, optionSource } from "../option-lists/parts.js";
import { optionOf } from "../option-lists/table.js";
import { queryOf } from "../query.js";
import type { ViewStore } from "./store.js";

interface CutQuery {
  show?: string;
  today?: string;
  timeZone?: string;
}

interface CutAsked {
  show: number;
  today: string;
  timeZone: string;
}

export interface ViewCutParts {
  views: ViewStore;
  stores: readonly EntityStore[];
  registrations: readonly EntityRegistration[];
  now: () => Date;
}

function askedOf({ show, today, timeZone }: CutQuery): CutAsked {
  const shown = showChoices.find((choice) => String(choice) === show);
  if (shown === undefined) throw new Refusal(400, copy.dashboard.kinds.savedView.errors.show);
  if (!isCalendarDay(today)) throw new Refusal(400, copy.server.views.todayError);
  if (timeZone === undefined) throw new Refusal(400, copy.server.notifications.noTimeZoneError);
  if (!isTimeZone(timeZone)) throw new Refusal(400, copy.server.fields.timeZoneError(timeZone));
  return { show: shown, today, timeZone };
}

async function optionsOf(db: Db, type: ResolvedEntityType): Promise<ListContext["options"]> {
  const lists = await Promise.all(
    optionListRefsOf(type).map(async (ref) => {
      const { table, scope } = optionSource(apiOptionListParts, ref);
      const definition = isBuiltInList(ref) ? optionListDefinition(ref) : userListDefinition({ id: ref, title: "", colored: false });
      const rows = (await db.select().from(table).where(scope).orderBy(asc(table.position), asc(table.name))) as Record<string, unknown>[];
      return [ref, rows.map((row) => optionOf(definition, row))] as const;
    }),
  );
  const byRef = new Map(lists);
  return (ref) => byRef.get(ref) ?? [];
}

async function withUnlinkedChoices(db: Db, registrations: readonly EntityRegistration[], state: ListState, fields: readonly ListField[], context: ListContext) {
  const asks = state.filters.flatMap((filter) => {
    const field = filter.type === "options" ? fields.find((candidate) => candidate.key === filter.field)?.field : undefined;
    if (filter.type !== "options" || field?.kind !== "relation") return [];
    const linked = new Set(context.linked(field.key).map((choice) => choice.id));
    const ids = filter.ids.filter((id) => !linked.has(id));
    return ids.length > 0 ? [{ field: field.key, target: field.target, ids }] : [];
  });
  if (asks.length === 0) return context;
  const found = await Promise.all(
    asks.map(async ({ field, target, ids }): Promise<[string, ChosenRecords]> => {
      const { table } = registrationOf(registrations, target);
      const rows = await inBatches(ids, 1, (batch) => db.select({ id: table.id }).from(table).where(inArray(table.id, batch)));
      return [field, { kept: [], pending: rows.map((row) => row.id as string) }];
    }),
  );
  return withChosen(context, new Map(found));
}

export function viewCutRoutes(db: Db, { views, stores, registrations, now }: ViewCutParts) {
  return async (app: FastifyInstance) => {
    app.get<{ Params: { id: string }; Querystring: CutQuery }>(
      "/api/views/:id/cut",
      { schema: queryOf("show", "today", "timeZone") },
      async (request): Promise<ViewCut> => {
        const { show, today, timeZone } = askedOf(request.query);
        const { id } = request.params;
        const view = isUuid(id) ? await views.get(db, id) : undefined;
        if (!view) throw new Refusal(404, viewGone);
        const store = registrationOf(stores, view.entityType);
        const typeRead = store.resolve(db);
        const [type, records, options] = await Promise.all([typeRead, store.list(db), typeRead.then((resolved) => optionsOf(db, resolved))]);
        const fields = listFieldsOf(type);
        const shown = viewState(view);
        const context = await withUnlinkedChoices(db, registrations, shown, fields, { options, linked: linkedRecordsOf(records), timeZone });
        const result = applyListState(records, shown, fields, context, today);
        const state = resolveListState(shown, fields, context);
        const next = soonestFollowUp(records, now().getTime());
        return { view, state, ...cutListResult(result, state, show), next: next === null ? null : new Date(next).toISOString() };
      },
    );
  };
}
