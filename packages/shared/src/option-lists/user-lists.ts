import { isRecord, type ParseResult } from "../parse.js";
import type { OptionListDefinition } from "./definition.js";
import { optionLists } from "./registry.js";

// An Option list the user made. Its id is its ref (see OptionListRef) and its url slug.
export interface UserOptionList {
  id: string;
  title: string;
  colored: boolean;
}

export type UserOptionListDraft = Omit<UserOptionList, "id">;

export type UserOptionListPatch = Partial<UserOptionListDraft>;

export const maxListTitleLength = 80;

const nameRequired = "Name is required.";

export const listTitleTaken = "A list with this name exists.";

export function userListDefinition(list: UserOptionList): OptionListDefinition {
  return {
    slug: list.id,
    title: list.title,
    labels: { singular: "Option", plural: "Options" },
    color: "palette",
    extras: {},
    colored: list.colored,
  };
}

// Built-in titles are checked here; the api checks the user's own lists.
export function parseListTitle(input: unknown): ParseResult<string> {
  const title = typeof input === "string" ? input.trim() : "";
  if (!title) return { ok: false, message: nameRequired };
  if (title.length > maxListTitleLength) return { ok: false, message: `Name can't be over ${maxListTitleLength} characters.` };
  const lower = title.toLowerCase();
  if (optionLists.some((list) => list.title.toLowerCase() === lower)) return { ok: false, message: listTitleTaken };
  return { ok: true, value: title };
}

const listKeys = ["title", "colored"];

// A patch names only what changes; a create needs a title.
export function parseUserListPatch(input: unknown): ParseResult<UserOptionListPatch> {
  if (!isRecord(input)) return { ok: false, message: "A list must be an object." };
  const unknown = Object.keys(input).find((key) => !listKeys.includes(key));
  if (unknown) return { ok: false, message: `Unknown setting: ${unknown}.` };
  const patch: UserOptionListPatch = {};
  if (Object.hasOwn(input, "title")) {
    const title = parseListTitle(input.title);
    if (!title.ok) return title;
    patch.title = title.value;
  }
  if (Object.hasOwn(input, "colored")) {
    if (typeof input.colored !== "boolean") return { ok: false, message: "Color must be on or off." };
    patch.colored = input.colored;
  }
  return { ok: true, value: patch };
}

export function parseUserListCreate(input: unknown): ParseResult<UserOptionListDraft> {
  const patch = parseUserListPatch(input);
  if (!patch.ok) return patch;
  if (patch.value.title === undefined) return { ok: false, message: nameRequired };
  return { ok: true, value: { title: patch.value.title, colored: patch.value.colored ?? false } };
}
