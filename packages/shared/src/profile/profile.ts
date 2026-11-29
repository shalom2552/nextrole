import { copy } from "../copy/index.js";
import type { FieldDefinition } from "../entity-types.js";
import { maxSalaryAmount } from "../fields/salary.js";
import { parseFields } from "../fields/entity-values.js";
import { emptyFieldValue } from "../fields/values.js";
import type { OptionListSlug } from "../option-lists/registry.js";
import { failFields, type FieldsResult, isRecord } from "../parse.js";
import { type CurrencyCode, parseCurrency } from "./currency.js";

const labels = copy.app.settings.profile;

export const profileFields = [
  { key: "fullName", label: labels.fullName, kind: "text" },
  { key: "headline", label: labels.headline, kind: "text" },
  { key: "location", label: labels.location, kind: "singleOption", list: "locations" },
  { key: "email", label: labels.email, kind: "email" },
  { key: "phone", label: labels.phone, kind: "phone" },
  { key: "pitch", label: labels.pitch, kind: "longText" },
  { key: "linkedin", label: labels.linkedin, kind: "url" },
  { key: "github", label: labels.github, kind: "url" },
  { key: "website", label: labels.website, kind: "url" },
  { key: "targetRoles", label: labels.targetRoles, kind: "multiOption", list: "roles" },
  { key: "targetLocations", label: labels.targetLocations, kind: "multiOption", list: "locations" },
  { key: "salaryMinimum", label: labels.salaryMinimum, kind: "number", min: 0, max: maxSalaryAmount, whole: true },
  { key: "salaryTarget", label: labels.salaryTarget, kind: "number", min: 0, max: maxSalaryAmount, whole: true },
  { key: "noticePeriod", label: labels.noticePeriod, kind: "text", placeholder: labels.noticePeriodPlaceholder },
  { key: "availableFrom", label: labels.availableFrom, kind: "date" },
  { key: "workAuthorization", label: labels.workAuthorization, kind: "text", placeholder: labels.workAuthorizationPlaceholder },
] as const satisfies readonly FieldDefinition<string, OptionListSlug>[];

export type ProfileField = (typeof profileFields)[number];

export type ProfileFieldKey = ProfileField["key"];

interface ValueOfKind {
  text: string | null;
  longText: string | null;
  email: string | null;
  phone: string | null;
  url: string | null;
  date: string | null;
  number: number | null;
  singleOption: string | null;
  multiOption: readonly string[];
}

type ProfileValue<Key extends ProfileFieldKey> = ValueOfKind[Extract<ProfileField, { key: Key }>["kind"]];

export const currencyKey = "currency";

export type Profile = { [Key in ProfileFieldKey]: ProfileValue<Key> } & { [currencyKey]: CurrencyCode | null };

export type ProfilePatch = Partial<Profile>;

export const emptyProfile = Object.fromEntries([...profileFields.map((field) => [field.key, emptyFieldValue(field)]), [currencyKey, null]]) as Profile;

export function parseProfilePatch(input: unknown): FieldsResult<ProfilePatch> {
  if (!isRecord(input)) return { ok: false, message: labels.mustBeObject, errors: {} };
  const { [currencyKey]: currency, ...rest } = input;
  const parsed = parseFields(profileFields, rest, "update", () => false);
  const errors: Record<string, string> = {};
  for (const [key, message] of Object.entries(parsed.errors)) {
    errors[key] = profileFields.some((field) => field.key === key) ? message : labels.unknown(key);
  }
  const value: Record<string, unknown> = { ...parsed.value };
  if (Object.hasOwn(input, currencyKey)) {
    const code = parseCurrency(currency);
    if (code.ok) value[currencyKey] = code.value;
    else errors[currencyKey] = code.message;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: value as ProfilePatch };
}
