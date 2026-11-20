import { common } from "../copy/common.js";
import { optionLists as copy } from "../copy/option-lists.js";
import { terms } from "../copy/terms.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import type { OptionListDefinition } from "./definition.js";
import { optionLists } from "./registry.js";

// An Option list the user made. Its id is its ref (see OptionListRef) and its url slug.
export interface UserOptionList {
  id: string;
  title: string;
}

export type UserOptionListDraft = Omit<UserOptionList, "id">;

export type UserOptionListPatch = Partial<UserOptionListDraft>;

export const maxListTitleLength = 80;

const nameRequired = common.requiredError(copy.name);

export const listTitleTaken = common.nameTakenError(terms.list);

export function userListDefinition(list: UserOptionList): OptionListDefinition {
  return {
    slug: list.id,
    title: list.title,
    labels: terms.option,
    color: "palette",
    extras: {},
  };
}

// Built-in titles are checked here; the api checks the user's own lists.
export function parseListTitle(input: unknown): ParseResult<string> {
  const title = typeof input === "string" ? cleanText(input) : "";
  if (!title) return fail(nameRequired);
  if (title.length > maxListTitleLength) return fail(tooLong(copy.name, maxListTitleLength));
  const lower = title.toLowerCase();
  if (optionLists.some((list) => list.title.toLowerCase() === lower)) return fail(listTitleTaken);
  return ok(title);
}

const listKeys = ["title"];

// A patch names only what changes; a create needs a title.
export function parseUserListPatch(input: unknown): ParseResult<UserOptionListPatch> {
  if (!isRecord(input)) return fail(copy.errors.listNotObject);
  const unknown = Object.keys(input).find((key) => !listKeys.includes(key));
  if (unknown) return fail(copy.errors.unknownSetting(unknown));
  const patch: UserOptionListPatch = {};
  if (Object.hasOwn(input, "title")) {
    const title = parseListTitle(input.title);
    if (!title.ok) return title;
    patch.title = title.value;
  }
  return ok(patch);
}

export function parseUserListCreate(input: unknown): ParseResult<UserOptionListDraft> {
  const patch = parseUserListPatch(input);
  if (!patch.ok) return patch;
  if (patch.value.title === undefined) return fail(nameRequired);
  return ok({ title: patch.value.title });
}
