import { copy } from "../copy/index.js";
import type { EntityType, FieldDefinition, FieldKind } from "../entity-types.js";
import { isUuid } from "../ids.js";
import { isBuiltInList, type OptionListRef, optionListDefinition } from "../option-lists/registry.js";
import { parseListTitle } from "../option-lists/user-lists.js";
import { cleanText, type FieldsResult, failFields, isRecord, tooLong } from "../parse.js";
import { type EntitySlug, linkableTypeOf } from "../registry.js";

export const customFieldKinds = [
  "text",
  "longText",
  "number",
  "date",
  "checkbox",
  "url",
  "email",
  "phone",
  "list",
  "relation",
  "salary",
] as const;

export type CustomFieldKind = (typeof customFieldKinds)[number];

// The words the field sheet shows for each type and setting, and the change labels name.
export const customFieldKindLabels: Record<CustomFieldKind, string> = {
  text: copy.fields.types.text,
  longText: copy.fields.types.longText,
  number: copy.fields.types.number,
  date: copy.fields.types.date,
  checkbox: copy.fields.types.checkbox,
  url: copy.fields.types.url,
  email: copy.fields.types.email,
  phone: copy.fields.types.phone,
  list: copy.fields.types.list,
  relation: copy.fields.types.relation,
  salary: copy.fields.types.salary,
};

export const customFieldSettingLabels = copy.fields.settings;

// What a write may name as a field's list: one that exists, or a new one made with the field.
export interface NewList {
  new: string;
}

export type ListChoice = OptionListRef | NewList;

export function isNewList(list: ListChoice): list is NewList {
  return typeof list === "object";
}

export type CustomFieldSettings<List extends ListChoice = OptionListRef> =
  | { kind: "text" | "longText" | "checkbox" | "url" | "email" | "phone" | "salary" }
  | { kind: "number"; min: number | null; max: number | null }
  | { kind: "date"; time: boolean }
  | { kind: "list"; list: List; several: boolean }
  | { kind: "relation"; target: EntitySlug; several: boolean };

export interface CustomFieldBase {
  id: string;
  entityType: EntitySlug;
  label: string;
  position: number;
  showInTable: boolean;
}

export type CustomFieldDefinition<List extends ListChoice = OptionListRef> = CustomFieldBase & CustomFieldSettings<List>;

// What a create holds; the api adds the id, the entity type and the position (after the type's last field).
export type CustomFieldDraft<List extends ListChoice = OptionListRef> = Pick<CustomFieldBase, "label" | "showInTable"> &
  CustomFieldSettings<List>;

export const maxCustomFieldLabelLength = 80;

type Errors = Record<string, string>;

const commonKeys = ["label", "kind", "showInTable"];

const settingKeys: { readonly [K in CustomFieldKind]: readonly string[] } = {
  text: [],
  longText: [],
  checkbox: [],
  url: [],
  email: [],
  phone: [],
  salary: [],
  number: ["min", "max"],
  date: ["time"],
  list: ["list", "several"],
  relation: ["target", "several"],
};

function isCustomFieldKind(value: unknown): value is CustomFieldKind {
  return customFieldKinds.includes(value as CustomFieldKind);
}

// A user list id is only checked for shape here; the api checks the list exists.
function readList(value: unknown): ListChoice | undefined {
  if (isBuiltInList(value)) return optionListDefinition(value).ownSection ? undefined : value;
  if (isUuid(value)) return value;
  if (isRecord(value) && Object.keys(value).length === 1 && typeof value.new === "string") return { new: value.new };
  return undefined;
}

// A setting the write leaves out keeps its current value when the kind stays, else takes the kind's default.
function setting<T>(
  input: Record<string, unknown>,
  key: string,
  current: T | undefined,
  fallback: T | undefined,
  read: (value: unknown) => T | undefined,
  message: string,
  errors: Errors,
): T | undefined {
  if (!Object.hasOwn(input, key)) {
    const kept = current ?? fallback;
    if (kept === undefined) errors[key] = message;
    return kept;
  }
  const value = read(input[key]);
  if (value === undefined) errors[key] = message;
  return value;
}

const readBoolean = (value: unknown) => (typeof value === "boolean" ? value : undefined);

const readBound = (value: unknown) =>
  value === null ? null : typeof value === "number" && Number.isFinite(value) ? value : undefined;

function parseSettings(
  kind: CustomFieldKind,
  input: Record<string, unknown>,
  current: CustomFieldSettings | undefined,
  errors: Errors,
): CustomFieldSettings<ListChoice> | null {
  const same = current?.kind === kind ? current : undefined;
  switch (kind) {
    case "number": {
      const base = same?.kind === "number" ? same : undefined;
      const min = setting(input, "min", base?.min, null, readBound, copy.fields.errors.minNumber, errors);
      const max = setting(input, "max", base?.max, null, readBound, copy.fields.errors.maxNumber, errors);
      if (min === undefined || max === undefined) return null;
      if (min !== null && max !== null && min > max) {
        errors.max = copy.fields.errors.maxBelowMin;
        return null;
      }
      return { kind, min, max };
    }
    case "date": {
      const base = same?.kind === "date" ? same : undefined;
      const time = setting(input, "time", base?.time, false, readBoolean, copy.fields.errors.timeOnOff, errors);
      return time === undefined ? null : { kind, time };
    }
    case "list": {
      const base = same?.kind === "list" ? same : undefined;
      const list = setting<ListChoice>(input, "list", base?.list, undefined, readList, copy.fields.errors.pickList, errors);
      const several = setting(input, "several", base?.several, false, readBoolean, copy.fields.errors.severalOnOff, errors);
      if (list !== undefined && isNewList(list)) {
        const title = parseListTitle(list.new);
        if (!title.ok) {
          errors.list = title.message;
          return null;
        }
        list.new = title.value;
      }
      return list === undefined || several === undefined ? null : { kind, list, several };
    }
    case "relation": {
      const base = same?.kind === "relation" ? same : undefined;
      const target = setting(
        input,
        "target",
        base?.target,
        undefined,
        (v) => (linkableTypeOf(v) ? (v as EntitySlug) : undefined),
        copy.server.pickRecordTypeError,
        errors,
      );
      const several = setting(input, "several", base?.several, false, readBoolean, copy.fields.errors.severalOnOff, errors);
      return target === undefined || several === undefined ? null : { kind, target, several };
    }
    default:
      return { kind };
  }
}

function parseLabel(
  type: EntityType,
  definitions: readonly CustomFieldDefinition[],
  ownId: string | undefined,
  input: unknown,
  errors: Errors,
): string | undefined {
  const label = typeof input === "string" ? cleanText(input) : "";
  if (!label) {
    errors.label = copy.fields.errors.nameRequired;
    return undefined;
  }
  if (label.length > maxCustomFieldLabelLength) {
    errors.label = tooLong(copy.fields.errors.nameSubject, maxCustomFieldLabelLength);
    return undefined;
  }
  const lower = label.toLowerCase();
  const taken = [
    ...type.fields.map((field) => field.label),
    ...definitions.filter((field) => field.entityType === type.slug && field.id !== ownId).map((field) => field.label),
  ];
  if (taken.some((other) => other.toLowerCase() === lower)) {
    errors.label = copy.fields.errors.nameTaken;
    return undefined;
  }
  return label;
}

function finish<T>(value: T, errors: Errors): FieldsResult<T> {
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value };
}

function checkKeys(input: Record<string, unknown>, kind: CustomFieldKind, errors: Errors): void {
  const allowed = [...commonKeys, ...settingKeys[kind]];
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) errors[key] = copy.fields.errors.unknownSetting(key);
  }
}

// `type` is the registry entry (built-in fields only); `definitions` are the saved custom fields, of any type.
export function parseCustomFieldCreate(
  type: EntityType,
  definitions: readonly CustomFieldDefinition[],
  input: unknown,
): FieldsResult<CustomFieldDraft<ListChoice>> {
  if (!isRecord(input)) return { ok: false, message: copy.fields.errors.mustBeObject, errors: {} };
  const errors: Errors = {};
  const label = parseLabel(type, definitions, undefined, input.label, errors);
  const showInTable = Object.hasOwn(input, "showInTable") ? readBoolean(input.showInTable) : false;
  if (showInTable === undefined) errors.showInTable = copy.fields.errors.showInTableOnOff;
  if (!isCustomFieldKind(input.kind)) {
    errors.kind = copy.fields.errors.pickType;
    return failFields(errors);
  }
  checkKeys(input, input.kind, errors);
  const settings = parseSettings(input.kind, input, undefined, errors);
  if (label === undefined || showInTable === undefined || settings === null) return failFields(errors);
  return finish({ label, showInTable, ...settings }, errors);
}

// A patch names only what changes; a new kind takes its settings from the patch, or their defaults.
export function parseCustomFieldPatch(
  type: EntityType,
  definitions: readonly CustomFieldDefinition[],
  current: CustomFieldDefinition,
  input: unknown,
): FieldsResult<CustomFieldDefinition<ListChoice>> {
  if (!isRecord(input)) return { ok: false, message: copy.fields.errors.mustBeObject, errors: {} };
  const errors: Errors = {};
  const label = Object.hasOwn(input, "label")
    ? parseLabel(type, definitions, current.id, input.label, errors)
    : current.label;
  const showInTable = Object.hasOwn(input, "showInTable") ? readBoolean(input.showInTable) : current.showInTable;
  if (showInTable === undefined) errors.showInTable = copy.fields.errors.showInTableOnOff;
  const kind = Object.hasOwn(input, "kind") ? input.kind : current.kind;
  if (!isCustomFieldKind(kind)) {
    errors.kind = copy.fields.errors.pickType;
    return failFields(errors);
  }
  checkKeys(input, kind, errors);
  const settings = parseSettings(kind, input, current, errors);
  if (label === undefined || showInTable === undefined || settings === null) return failFields(errors);
  const { id, entityType, position } = current;
  return finish({ id, entityType, position, label, showInTable, ...settings }, errors);
}

export type ResolvedField = FieldDefinition & { custom: CustomFieldDefinition | null };

// A type's built-in fields followed by its custom fields; a custom field's key is its definition id.
export interface ResolvedEntityType extends EntityType {
  fields: readonly ResolvedField[];
}

const searchableKinds: ReadonlySet<FieldKind> = new Set(["text", "longText", "url", "email", "phone", "singleOption", "multiOption"]);

export function customFieldOf(definition: CustomFieldDefinition): FieldDefinition {
  const { id: key, label } = definition;
  switch (definition.kind) {
    case "number": {
      const { min, max } = definition;
      return { key, label, kind: "number", ...(min !== null && { min }), ...(max !== null && { max }) };
    }
    case "date":
      return { key, label, kind: "date", ...(definition.time && { time: true }) };
    case "list":
      return { key, label, kind: definition.several ? "multiOption" : "singleOption", list: definition.list };
    case "relation":
      return { key, label, kind: "relation", target: definition.target, several: definition.several };
    default:
      return { key, label, kind: definition.kind };
  }
}

const byPosition = (a: CustomFieldDefinition, b: CustomFieldDefinition) =>
  a.position - b.position || a.id.localeCompare(b.id);

export function resolveEntityType(type: EntityType, definitions: readonly CustomFieldDefinition[]): ResolvedEntityType {
  const custom = definitions
    .filter((definition) => definition.entityType === type.slug)
    .sort(byPosition)
    .map((definition): ResolvedField => ({ ...customFieldOf(definition), custom: definition }));
  return {
    ...type,
    fields: [...type.fields.map((field): ResolvedField => ({ ...field, custom: null })), ...custom],
    searchable: [...type.searchable, ...custom.filter((field) => searchableKinds.has(field.kind)).map((field) => field.key)],
  };
}
