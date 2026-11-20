import { common } from "../copy/common.js";
import { records } from "../copy/records.js";
import { type EntityType, namedByText } from "../entity-types.js";
import type { EntityValues, RelatedRecord } from "../fields/entity-values.js";
import { fieldTextLimits, parseString } from "../fields/values.js";
import { isUuid } from "../ids.js";
import type { OptionListDefinition } from "../option-lists/definition.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";

// A join table between two record types, each link with a role from `roleList`. `sides` holds exactly two, in order:
// change labels name the first linked to the second. A side's name keys its record in requests (`contactId`,
// `newContact`, `?contact=`), and the api derives the table and its columns from the names.
export interface LinkDefinition<Slug extends string = string, Side extends string = string> {
  slug: Slug;
  sides: Readonly<Record<Side, EntityType>>;
  roleList: OptionListDefinition;
  // Under the title of the sheet that edits a link's role.
  description?: string;
}

export function defineLink<const Slug extends string, const Side extends string>(link: LinkDefinition<Slug, Side>): LinkDefinition<Slug, Side> {
  if (Object.keys(link.sides).length !== 2) throw new Error(`link ${link.slug} must have two sides`);
  return link;
}

export type LinkSideOf<Link extends LinkDefinition> = Link extends LinkDefinition<string, infer Side> ? Side : never;

export function linkSideNames<Side extends string>(link: LinkDefinition<string, Side>): readonly [Side, Side] {
  return Object.keys(link.sides) as [Side, Side];
}

export function otherLinkSide<Side extends string>(link: LinkDefinition<string, Side>, side: Side): Side {
  const [first, second] = linkSideNames(link);
  return side === first ? second : first;
}

export function linkSideType(link: LinkDefinition, side: string): EntityType {
  const type = link.sides[side];
  if (!type) throw new Error(`link ${link.slug} has no ${side} side`);
  return type;
}

export const linkIdKey = <Side extends string>(side: Side) => `${side}Id` as const;

export const linkNewKey = (side: string) => `new${side.charAt(0).toUpperCase()}${side.slice(1)}`;

export type LinkRole = { id: string; name: string };

// The record as a relation names it; `values` lets a row show one of them (a Stage).
export type LinkOtherSide = RelatedRecord & { subtitle: string | null; values: EntityValues };

export type LinkOf<Side extends string = string> = { id: string; role: LinkRole | null } & { [S in Side as `${S}Id`]: string };

export type LinkRowOf<Side extends string = string> = LinkOf<Side> & { other: LinkOtherSide };

// A new link with both its records as the other's list shows them, so each side's list can show it without a refetch.
export type LinkWithSidesOf<Side extends string = string> = LinkOf<Side> & { [S in Side]: LinkOtherSide };

export type LinkedFrom<Side extends string = string> = { [S in Side]: { [K in S]: string } }[Side];

export type LinkFields = { roleId: string | null };

export type LinkSide = { id: string } | { name: string };

export type LinkCreateOf<Side extends string = string> = { [S in Side]: LinkSide } & LinkFields;

export type LinkPatch = Partial<LinkFields>;

// The row `side`'s list shows for a link.
export function linkRowOnSide<Side extends string>(link: LinkDefinition<string, Side>, side: Side, written: LinkWithSidesOf<Side>): LinkRowOf<Side> {
  const row: Record<string, unknown> = { ...written, other: written[otherLinkSide(link, side)] };
  for (const name of linkSideNames(link)) delete row[name];
  return row as LinkRowOf<Side>;
}

function parseRoleId(list: OptionListDefinition, input: unknown): ParseResult<string | null> {
  if (input === undefined || input === null || input === "") return ok(null);
  return isUuid(input) ? ok(input) : fail(records.links.roleOptionError(list.labels));
}

function parseSide(type: EntityType, id: unknown, created: unknown): ParseResult<LinkSide> {
  const label = type.labels.title.one;
  if (created === undefined) return isUuid(id) ? ok({ id }) : fail(common.requiredError(label));
  if (id !== undefined) return fail(records.links.sideBothError(label));
  if (!namedByText(type)) return fail(records.links.sideExistingError(label));
  if (!isRecord(created)) return fail(common.requiredError(label));
  const name = parseString(records.fields.name, created.name, fieldTextLimits.text);
  if (!name.ok) return name;
  return name.value === null ? fail(common.requiredError(records.fields.name)) : ok({ name: name.value });
}

export function parseNewLink<Side extends string>(link: LinkDefinition<string, Side>, input: unknown): ParseResult<LinkCreateOf<Side>> {
  if (!isRecord(input)) return fail(records.links.notObjectError);
  const sides: Partial<Record<Side, LinkSide>> = {};
  for (const side of linkSideNames(link)) {
    const parsed = parseSide(link.sides[side], input[linkIdKey(side)], input[linkNewKey(side)]);
    if (!parsed.ok) return parsed;
    sides[side] = parsed.value;
  }
  const roleId = parseRoleId(link.roleList, input.roleId);
  if (!roleId.ok) return roleId;
  return ok({ ...sides, roleId: roleId.value } as LinkCreateOf<Side>);
}

export function parseLinkEdit(link: LinkDefinition, input: unknown): ParseResult<LinkPatch> {
  if (!isRecord(input)) return fail(records.links.notObjectError);
  if (!("roleId" in input)) return ok({});
  const roleId = parseRoleId(link.roleList, input.roleId);
  return roleId.ok ? ok({ roleId: roleId.value }) : roleId;
}

type Sortable = { other: Pick<LinkOtherSide, "title"> };

export const linkOrder = (a: Sortable, b: Sortable) => a.other.title.localeCompare(b.other.title, undefined, { sensitivity: "base" });

export function sortLinks<T extends Sortable>(rows: readonly T[]): T[] {
  return [...rows].sort(linkOrder);
}
