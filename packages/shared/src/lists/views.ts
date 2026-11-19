import { common } from "../copy/common.js";
import { terms } from "../copy/terms.js";
import type { EntityType } from "../entity-types.js";
import { cleanText, type FieldsResult, fail, failFields, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import { entityTypeOf, pickRecordType } from "../registry.js";
import { defaultListState, type ListState, listStateKeys, parseListState, readListSetting } from "./state.js";
import { lists } from "../copy/lists.js";

export interface SavedView {
  id: string;
  entityType: string;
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
// At the name field, where it also says what to do; the undo refusal keeps the fact alone.
export const viewNameTakenAtField = lists.views.nameTakenAtField(viewNameTaken);

export const viewGone = lists.views.gone;

// One Unicode form, so a name typed two ways ("Café" as one character or as "e" and an accent) is one name: the same
// tab, and taken once.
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

// Spaces at a search's ends find nothing more, as a search splits on spaces, so a view neither stores them nor counts
// them as a change. Applied only where a view is saved or compared: the URL keeps what the search box sent, or the box
// would take its text back and lose a space just typed between two words.
export function asSaved(state: ListState): ListState {
  const search = state.search.trim();
  return search === state.search ? state : { ...state, search };
}

// A patch names only what changes. The view's type gives a state's default sort, so it is read against that type.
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
  if (!type) return failFields({ entityType: pickRecordType });
  const { name, state } = body.value;
  const patch = parseViewPatch({ name, state }, type);
  if (!patch.ok) return patch;
  return { ok: true, value: { entityType: type.slug, name: patch.value.name as string, state: patch.value.state as ListState } };
}

// A stored view was written by an older version of the list state, and a list must open whatever it holds, so this
// never fails: a key the state no longer has is ignored, and an unreadable setting reads as its default. Names of gone
// fields and options are left for `resolveListState`.
export function readStoredState(input: unknown, type: EntityType): ListState {
  const state: Record<string, unknown> = { ...defaultListState(type) };
  if (!isRecord(input)) return state as unknown as ListState;
  for (const key of listStateKeys) {
    if (!Object.hasOwn(input, key)) continue;
    const read = readListSetting(key, input[key]);
    if (read.ok) state[key] = read.value;
  }
  return state as unknown as ListState;
}
