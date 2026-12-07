import { common } from "../copy/common.js";
import { optionLists as copy } from "../copy/option-lists.js";
import { terms } from "../copy/terms.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import type { OptionListDefinition } from "./definition.js";
import { isBuiltInList, type OptionListRef, optionListDefinition, optionLists } from "./registry.js";

export interface UserOptionList {
  id: string;
  title: string;
  colored: boolean;
}

export type UserOptionListDraft = Pick<UserOptionList, "title">;

export type UserOptionListPatch = Partial<Omit<UserOptionList, "id">>;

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
    colored: list.colored,
  };
}

export const listDefinitionOf = (ref: OptionListRef): OptionListDefinition => (isBuiltInList(ref) ? optionListDefinition(ref) : userListDefinition({ id: ref, title: "", colored: false }));

export function parseListTitle(input: unknown): ParseResult<string> {
  const title = typeof input === "string" ? cleanText(input) : "";
  if (!title) return fail(nameRequired);
  if (title.length > maxListTitleLength) return fail(tooLong(copy.name, maxListTitleLength));
  const lower = title.toLowerCase();
  if (optionLists.some((list) => list.title.toLowerCase() === lower)) return fail(listTitleTaken);
  return ok(title);
}

const listKeys = ["title", "colored"];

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
  if (Object.hasOwn(input, "colored")) {
    if (typeof input.colored !== "boolean") return fail(copy.errors.colorOnOrOff);
    patch.colored = input.colored;
  }
  return ok(patch);
}

export function parseUserListCreate(input: unknown): ParseResult<UserOptionListDraft> {
  if (isRecord(input) && Object.hasOwn(input, "colored")) return fail(copy.errors.unknownSetting("colored"));
  const patch = parseUserListPatch(input);
  if (!patch.ok) return patch;
  if (patch.value.title === undefined) return fail(nameRequired);
  return ok({ title: patch.value.title });
}
