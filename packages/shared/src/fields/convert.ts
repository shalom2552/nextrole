import { copy } from "../copy/index.js";
import { type CustomFieldDefinition, type CustomFieldSettings, customFieldOf, type ListChoice } from "./custom-fields.js";
import { maxOptionNameLength } from "../option-lists/parse.js";
import { parseSalary, type Salary, salaryText } from "./salary.js";
import { datePattern, isEmptyValue, parseFieldValue } from "./values.js";

export interface ConvertOption {
  id: string;
  name: string;
}

export interface ConvertContext {
  from: readonly ConvertOption[];
  to: readonly ConvertOption[];
  timeZone: string;
}

export interface Conversion {
  value: unknown;
  lost: string | null;
}

export interface CustomFieldLoss {
  id: string;
  title: string;
  value: string;
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function zoneParts(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

function localDateTime(iso: string, timeZone: string): string {
  const p = zoneParts(Date.parse(iso), timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

function zonedInstant(date: string, time: string, timeZone: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wall;
  for (let pass = 0; pass < 2; pass++) {
    const p = zoneParts(guess, timeZone);
    guess += wall - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  }
  return new Date(guess).toISOString();
}

const orderedOptions = (ids: readonly unknown[], options: readonly ConvertOption[]) => options.filter((option) => ids.includes(option.id));

function relationTitles(value: unknown, options: readonly ConvertOption[]): string[] {
  const ids = Array.isArray(value) ? value : [value];
  return ids.flatMap((id) => options.find((option) => option.id === id)?.name ?? []);
}

export function valueText(value: unknown, settings: CustomFieldSettings, options: readonly ConvertOption[], timeZone: string): string {
  if (isEmptyValue(value)) return "";
  switch (settings.kind) {
    case "checkbox":
      return copy.fields.yes;
    case "date":
      return settings.time ? localDateTime(String(value), timeZone) : String(value);
    case "list": {
      const ids = Array.isArray(value) ? value : [value];
      return orderedOptions(ids, options)
        .map((option) => option.name)
        .join(", ");
    }
    case "relation":
      return relationTitles(value, options).join(", ");
    case "salary": {
      const salary = parseSalary("", value);
      return salary.ok && salary.value ? salaryText(salary.value, "en-US") : "";
    }
    default:
      return typeof value === "string" ? value : JSON.stringify(value);
  }
}

const field = (settings: CustomFieldSettings) =>
  customFieldOf({ id: "value", label: copy.terms.value.title.one, entityType: "organizations", position: 0, showInTable: false, ...settings } as CustomFieldDefinition);

function parsed(settings: CustomFieldSettings, input: unknown): unknown {
  const result = parseFieldValue(field(settings), input);
  return result.ok ? result.value : undefined;
}

const checked = new Set(["yes", "true", "x", "1", "on", "checked"]);
const unchecked = new Set(["no", "false", "0", "off", "unchecked"]);
const numberPattern = /^[-+]?(\d+\.?\d*|\.\d+)$/;
const wallTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/;
const zonedTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;

function fromText(text: string, to: CustomFieldSettings, timeZone: string): unknown {
  const trimmed = text.trim();
  switch (to.kind) {
    case "text":
      return parsed(to, trimmed.replace(/\s*\n\s*/g, " "));
    case "checkbox": {
      const lower = trimmed.toLowerCase();
      if (checked.has(lower)) return true;
      return unchecked.has(lower) ? false : undefined;
    }
    case "number":
      return numberPattern.test(trimmed) ? parsed(to, Number(trimmed)) : undefined;
    case "date": {
      const wall = wallTime.exec(trimmed);
      if (zonedTime.test(trimmed)) {
        const local = localDateTime(trimmed, timeZone);
        return to.time ? parsed(to, trimmed) : parsed(to, local.slice(0, 10));
      }
      if (wall) return to.time ? parsed(to, zonedInstant(wall[1] as string, wall[2] as string, timeZone)) : parsed(to, wall[1]);
      if (datePattern.test(trimmed) && parsed({ kind: "date", time: false }, trimmed) !== undefined) {
        return to.time ? parsed(to, zonedInstant(trimmed, "00:00", timeZone)) : trimmed;
      }
      return undefined;
    }
    default:
      return parsed(to, trimmed);
  }
}

function listItems(value: unknown, from: CustomFieldSettings, several: boolean, context: ConvertContext): { id?: string; name: string }[] {
  if (from.kind === "list") return orderedOptions(Array.isArray(value) ? value : [value], context.from);
  const text = valueText(value, from, context.from, context.timeZone).trim();
  const whole = context.to.some((option) => option.name.toLowerCase() === text.toLowerCase());
  const names = several && !whole ? text.split(",").map((name) => name.trim()) : [text];
  return names.filter((name) => name !== "").map((name) => ({ name }));
}

function toList(value: unknown, from: CustomFieldSettings, to: { several: boolean }, context: ConvertContext): Conversion {
  const items = listItems(value, from, to.several, context);
  const matched: string[] = [];
  const lost: string[] = [];
  for (const item of items) {
    const option =
      context.to.find((candidate) => candidate.id === item.id) ??
      context.to.find((candidate) => candidate.name.toLowerCase() === item.name.toLowerCase());
    if (!option) lost.push(item.name);
    else if (matched.includes(option.id)) continue;
    else if (!to.several && matched.length > 0) lost.push(item.name);
    else matched.push(option.id);
  }
  const kept = to.several ? (matched.length > 0 ? matched : null) : (matched[0] ?? null);
  return { value: kept, lost: lost.length > 0 ? lost.join(", ") : null };
}

function convertRelation(
  value: unknown,
  from: CustomFieldSettings & { kind: "relation" },
  to: CustomFieldSettings & { kind: "relation" },
  options: readonly ConvertOption[],
): Conversion {
  const ids = (Array.isArray(value) ? value : [value]) as string[];
  const lost = (dropped: readonly string[]) => (dropped.length > 0 ? relationTitles(dropped, options).join(", ") || null : null);
  if (from.target !== to.target) return { value: null, lost: lost(ids) };
  if (to.several) return { value: ids, lost: null };
  return { value: ids[0] ?? null, lost: lost(ids.slice(1)) };
}

const kept = (next: unknown, whole: () => string): Conversion => (next === undefined ? { value: null, lost: whole() } : { value: next, lost: null });

export function convertValue(value: unknown, from: CustomFieldSettings, to: CustomFieldSettings<ListChoice>, context: ConvertContext): Conversion {
  if (isEmptyValue(value)) return { value: null, lost: null };
  const whole = () => valueText(value, from, context.from, context.timeZone);
  if (from.kind === "relation" && to.kind === "relation") return convertRelation(value, from, to, context.from);
  if (to.kind === "relation") return { value: null, lost: whole() };
  if (to.kind === "list") return toList(value, from, to, context);
  if (from.kind === "number" && to.kind === "salary") return kept(parsed(to, { amount: value, period: "year" }), whole);
  if (from.kind === "salary" && to.kind === "number") {
    const { amount, period } = value as Salary;
    const next = kept(parsed(to, amount), whole);
    return next.value === null || period === "year" ? next : { ...next, lost: whole().replace(/^\S+ /, "") };
  }
  const sameShape = from.kind === to.kind && !(from.kind === "date" && to.kind === "date" && from.time !== to.time);
  const next = sameShape ? parsed(to, value) : fromText(whole(), to, context.timeZone);
  if (next === undefined) return { value: null, lost: whole() };
  const dropsTime = from.kind === "date" && from.time && to.kind === "date" && !to.time;
  return { value: isEmptyValue(next) ? null : next, lost: dropsTime ? whole().slice(11) : null };
}

export function seedOptionNames(
  values: readonly unknown[],
  from: CustomFieldSettings,
  several: boolean,
  context: Omit<ConvertContext, "to">,
): string[] {
  const names = new Map<string, string>();
  for (const value of values) {
    if (isEmptyValue(value)) continue;
    for (const { name } of listItems(value, from, several, { ...context, to: [] })) {
      const trimmed = name.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && trimmed.length <= maxOptionNameLength && !names.has(key)) names.set(key, trimmed);
    }
  }
  return [...names.values()];
}
