import {
  applyListState,
  type ChosenRecords,
  copy,
  type Option,
  cutListResult,
  isCalendarDay,
  isUuid,
  type ListContext,
  type ListField,
  type ListState,
  type OptionListRef,
  linkableTypes,
  linkedRecordsOf,
  listDefinitionOf,
  listFieldsOf,
  optionListRefsOf,
  type ResolvedEntityType,
  resolveListState,
  showChoices,
  soonestFollowUp,
  type ViewCut,
  viewGone,
  viewState,
  withChosen,
} from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { inBatches } from "../db/batches.js";
import type { Db } from "../db/database.js";
import type { JournalReader } from "../journal/journal.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { Refusal } from "../errors.js";
import { apiOptionListParts, optionSource } from "../option-lists/parts.js";
import { optionRows } from "../option-lists/store.js";
import { optionOf } from "../option-lists/table.js";
import { queryOf, timeZoneOf } from "../query.js";
import type { ViewStore } from "./store.js";

export interface CutQuery {
  show?: string;
  today?: string;
  timeZone?: string;
}

interface CutAsked {
  show: number;
  today: string;
  timeZone: string;
}

interface ViewCutParts {
  views: ViewStore;
  stores: readonly EntityStore[];
  registrations: readonly EntityRegistration[];
  now: () => Date;
}

export function askedOf({ show, today, timeZone }: CutQuery): CutAsked {
  const shown = showChoices.find((choice) => String(choice) === show);
  if (shown === undefined) throw new Refusal(400, copy.server.views.showError);
  if (!isCalendarDay(today)) throw new Refusal(400, copy.server.views.todayError);
  return { show: shown, today, timeZone: timeZoneOf(timeZone) };
}

export async function optionsOf(db: JournalReader, type: ResolvedEntityType): Promise<ListContext["options"]> {
  const byRef = new Map<OptionListRef, Option[]>();
  for (const ref of optionListRefsOf(type)) {
    const { table, scope } = optionSource(apiOptionListParts, ref);
    const definition = listDefinitionOf(ref);
    byRef.set(
      ref,
      (await optionRows(db, table, scope)).map((row) => optionOf(definition, row)),
    );
  }
  return (ref) => byRef.get(ref) ?? [];
}

async function withUnlinkedChoices(db: Db, registrations: readonly EntityRegistration[], state: ListState, fields: readonly ListField[], context: ListContext) {
  const asks = state.filters.flatMap((filter) => {
    const field = filter.type === "options" ? fields.find((candidate) => candidate.key === filter.field)?.field : undefined;
    const targets = field?.kind === "relation" ? [field.target] : field?.kind === "recordLinks" ? linkableTypes.map((type) => type.slug) : [];
    if (filter.type !== "options" || !field || targets.length === 0) return [];
    const linked = new Set(context.linked(field.key).map((choice) => choice.id));
    const ids = filter.ids.filter((id) => !linked.has(id));
    return ids.length > 0 ? [{ field: field.key, targets, ids }] : [];
  });
  if (asks.length === 0) return context;
  const found = await Promise.all(
    asks.map(async ({ field, targets, ids }): Promise<[string, ChosenRecords]> => {
      const pending: string[] = [];
      for (const target of targets) {
        const { table } = registrationOf(registrations, target);
        const rows = await inBatches(ids, 1, (batch) => db.select({ id: table.id }).from(table).where(inArray(table.id, batch)));
        pending.push(...rows.map((row) => row.id as string));
      }
      return [field, { kept: [], pending }];
    }),
  );
  return withChosen(context, new Map(found));
}

export function viewCutRoutes(db: Db, { views, stores, registrations, now }: ViewCutParts) {
  return async (app: FastifyInstance) => {
    app.get<{ Params: { id: string }; Querystring: CutQuery }>("/api/views/:id/cut", { schema: queryOf("show", "today", "timeZone") }, async (request): Promise<ViewCut> => {
      const { show, today, timeZone } = askedOf(request.query);
      const { id } = request.params;
      const view = isUuid(id) ? await views.get(db, id) : undefined;
      if (!view) throw new Refusal(404, viewGone);
      const store = registrationOf(stores, view.entityType);
      const typeRead = store.resolve(db);
      const shown = viewState(view);
      const [type, live, archived, options] = await Promise.all([typeRead, store.list(db), shown.showArchived ? store.list(db, true) : [], typeRead.then((resolved) => optionsOf(db, resolved))]);
      const records = [...live, ...archived];
      const fields = listFieldsOf(type);
      const context = await withUnlinkedChoices(db, registrations, shown, fields, { options, linked: linkedRecordsOf(records), timeZone });
      const result = applyListState(records, shown, fields, context, today);
      const state = resolveListState(shown, fields, context, today);
      const next = soonestFollowUp(records, now().getTime());
      return { view, state, ...cutListResult(result, { state, fields, context, today }, show), next: next === null ? null : new Date(next).toISOString() };
    });
  };
}
