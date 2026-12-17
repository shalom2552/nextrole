import { common } from "../copy/common.js";
import { terms } from "../copy/terms.js";
import type { EntityType } from "../entity-types.js";
import { cleanText, type FieldsResult, fail, failFields, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import { type EntitySlug, entityTypeOf } from "../registry.js";
import { isUuid } from "../ids.js";
import { server } from "../copy/server.js";
import { defaultListState, type ListState, listStateKeys, parseListState, readListSetting } from "./state.js";
import { lists } from "../copy/lists.js";
import { allViewKey, builtInViews, builtInWith } from "./built-in-views.js";

export interface SavedView {
  id: string;
  entityType: string;
  key: string | null;
  name: string;
  state: ListState;
  createdAt: string;
  updatedAt: string;
}

export interface SavedViewDraft {
  entityType: string;
  name: string;
  state: ListState;
}

export type SavedViewPatch = Partial<Pick<SavedViewDraft, "name" | "state">>;

export const viewNameLimit = 60;

export const viewNameTaken = common.nameTakenError(terms.view);

export const viewGone = lists.views.gone;

function readName(input: unknown): ParseResult<string> {
  const name = typeof input === "string" ? cleanText(input).normalize("NFC") : "";
  if (!name) return fail(common.requiredError(lists.views.name));
  if (name.length > viewNameLimit) return fail(tooLong(lists.views.name, viewNameLimit));
  return ok(name);
}

function readBody(input: unknown, keys: readonly string[]): FieldsResult<Record<string, unknown>> {
  if (!isRecord(input)) return failFields({ view: lists.views.mustBeObject });
  const unknown = Object.keys(input).find((key) => !keys.includes(key));
  if (unknown !== undefined) return failFields({ [unknown]: lists.views.unknownSetting(unknown) });
  return { ok: true, value: input };
}

export function asSaved(state: ListState): ListState {
  return state.search === "" ? state : { ...state, search: "" };
}

export function parseViewPatch(input: unknown, type: EntityType): FieldsResult<SavedViewPatch> {
  const body = readBody(input, ["name", "state"]);
  if (!body.ok) return body;
  const errors: Record<string, string> = {};
  const patch: SavedViewPatch = {};
  if (Object.hasOwn(body.value, "name")) {
    const name = readName(body.value.name);
    if (name.ok) patch.name = name.value;
    else errors.name = name.message;
  }
  if (Object.hasOwn(body.value, "state")) {
    const state = parseListState(body.value.state, type);
    if (state.ok) patch.state = asSaved(state.value);
    else errors.state = state.message;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: patch };
}

export function parseViewDraft(input: unknown): FieldsResult<SavedViewDraft> {
  const body = readBody(input, ["entityType", "name", "state"]);
  if (!body.ok) return body;
  const type = entityTypeOf(body.value.entityType);
  if (!type) return failFields({ entityType: server.pickRecordTypeError });
  const { name, state } = body.value;
  const patch = parseViewPatch({ name, state }, type);
  if (!patch.ok) return patch;
  return { ok: true, value: { entityType: type.slug, name: patch.value.name as string, state: patch.value.state as ListState } };
}

export interface ViewOrder {
  entityType: EntitySlug;
  ids: string[];
}

export const viewOrderPath = "/api/views/order";

export function parseViewOrder(input: unknown): FieldsResult<ViewOrder> {
  const body = readBody(input, ["entityType", "ids"]);
  if (!body.ok) return body;
  const type = entityTypeOf(body.value.entityType);
  if (!type) return failFields({ entityType: server.pickRecordTypeError });
  const { ids } = body.value;
  if (!Array.isArray(ids) || !ids.every(isUuid)) return failFields({ ids: lists.views.orderError });
  return { ok: true, value: { entityType: type.slug, ids } };
}

export const inViewOrder = ({ key }: Pick<SavedView, "key">) => key === null || key === allViewKey;

export function readStoredState(input: unknown, type: EntityType): ListState {
  const state: Record<string, unknown> = { ...defaultListState(type) };
  if (!isRecord(input)) return state as unknown as ListState;
  for (const key of listStateKeys) {
    if (key === "search" || !Object.hasOwn(input, key)) continue;
    const read = readListSetting(key, input[key]);
    if (read.ok) state[key] = read.value;
  }
  return state as unknown as ListState;
}

export function viewState(view: Pick<SavedView, "entityType" | "key" | "state">): ListState {
  const builtIn = view.key === null ? undefined : builtInViews.find((one) => one.entityType === view.entityType && one.key === view.key);
  return builtIn ? builtInWith(builtIn, view.state) : view.state;
}
