import {
  copy,
  type DayTime,
  dayOf,
  type DeclaredFieldKind,
  type EntityValues,
  type FieldOfKind,
  fixedListOf,
  fixedValueOf,
  idsOf,
  doneRuleOf,
  dueGroup,
  type Option,
  type OptionListDefinition,
  type OptionListRef,
  parseSalary,
  readDayTime,
  readDate,
  readFollowUp,
  type RelatedRecord,
  salaryText,
  whenText,
} from "@nextrole/shared";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { type LoadingQuery, loadFailure } from "../../api/query-client";
import { HiddenNames, OverflowList } from "../../components/OverflowList";
import { RepeatMark } from "../../components/RepeatMark";
import { dueTone, whenTones } from "../../components/when-tone";
import { FixedValueMark, fixedListMarks } from "../../fixed-lists/marks";
import { useListDefinition, useOptionList } from "../../option-lists/api";
import { isColored, useOptionHex } from "../../option-lists/colors";
import { BadgeLine, ColorOption } from "../../option-lists/OptionBadge";
import { contactHref, linkLabel, linkText } from "./href";

interface FieldCellProps<K extends DeclaredFieldKind> {
  field: FieldOfKind<K>;
  value: unknown;
  plain?: boolean;
  colorless?: boolean;
  dotless?: boolean;
  related?: Record<string, RelatedRecord>;
  values?: EntityValues;
  today?: string;
}

export type FieldCell<K extends DeclaredFieldKind> = (props: FieldCellProps<K>) => ReactNode;

const text = (value: unknown) => (typeof value === "string" ? value : null);

export function TextCell({ value }: FieldCellProps<"text" | "longText">) {
  const stored = text(value);
  return stored && <span title={stored}>{stored}</span>;
}

export const numberText = (value: unknown): string | null => (typeof value === "number" ? value.toLocaleString() : null);

export function NumberCell({ value }: FieldCellProps<"number">) {
  const shown = numberText(value);
  return shown && <span className="tabular-nums">{shown}</span>;
}

export function SalaryCell({ field, value }: FieldCellProps<"salary">) {
  const parsed = parseSalary(field.label, value);
  if (!parsed.ok || !parsed.value) return null;
  const shown = salaryText(parsed.value);
  return (
    <span title={shown} className="tabular-nums">
      {shown}
    </span>
  );
}

const shownToday = (today: string | undefined) => today ?? dayOf(new Date());

export function dateText(field: FieldOfKind<"date">, value: unknown, today: string): string | null {
  if (typeof value !== "string") return null;
  return readDate(value, today, { time: field.time && !field.dayOnly });
}

export function DateCell({ field, value, today }: FieldCellProps<"date">) {
  const shown = dateText(field, value, shownToday(today));
  return shown && <span className="tabular-nums">{shown}</span>;
}

const dayTimeWhen = (when: DayTime, today: string) => readDate(whenText(when), today, { time: when.timed });

function followUpParts(value: unknown, today: string) {
  const followUp = readFollowUp(value);
  if (!followUp) return null;
  const when = dayTimeWhen(followUp, today);
  return { when, overdue: dueTone(whenText(followUp), today) === "overdue", note: followUp.note, text: followUp.note ? copy.records.fields.withNote(when, followUp.note) : when };
}

export const followUpText = (value: unknown, today: string): string | null => followUpParts(value, today)?.text ?? null;

export function FollowUpCell({ value, today }: FieldCellProps<"followUp">) {
  const parts = followUpParts(value, shownToday(today));
  if (!parts) return null;
  return (
    <span title={parts.text}>
      <span className={cn("tabular-nums", parts.overdue && whenTones.overdue)}>{parts.when}</span>
      {parts.note && `${copy.common.separator}${parts.note}`}
    </span>
  );
}

export function dayTimeText(value: unknown, today: string): string | null {
  const when = readDayTime(value);
  return when && dayTimeWhen(when, today);
}

export function ReminderCell({ field, value, values, today }: FieldCellProps<"reminder">) {
  const when = readDayTime(value);
  if (!when) return null;
  const day = shownToday(today);
  const rule = doneRuleOf(field);
  const group = dueGroup(whenText(when), values !== undefined && (rule?.is(values) ?? false), day);
  if (group === "done" && !rule?.keepsDay) return <span className={whenTones.done}>{copy.records.notes.doneMark}</span>;
  const shown = dayTimeWhen(when, day);
  return (
    <span title={shown} className={cn("inline-flex max-w-full items-center gap-inline tabular-nums", group === "overdue" && whenTones.overdue, group === "done" && whenTones.done)}>
      <span className="truncate">{shown}</span>
      <RepeatMark value={value} />
    </span>
  );
}

export function FixedOptionCell({ field, value, values, today, dotless }: FieldCellProps<"fixedOption">) {
  const found = fixedValueOf(fixedListOf(field.fixedList), value);
  const marks = fixedListMarks[field.fixedList];
  const tone = found && marks?.tones[found.value];
  if (!found || !tone) return found?.label ?? null;
  const age = values && today !== undefined ? marks.age?.(found.value, values, today) : null;
  return dotless ? (age ?? found.label) : <FixedValueMark label={found.label} tone={tone} age={age} />;
}

export function CheckboxCell({ field, value }: FieldCellProps<"checkbox">) {
  return value === true ? (
    <span className="flex h-full items-center">
      <CheckIcon role="img" className="size-icon" aria-label={field.label} />
    </span>
  ) : null;
}

function UrlLink({ url }: { url: string }) {
  return (
    <a href={contactHref("url", url)} target="_blank" rel="noreferrer" title={url} className="inline-flex max-w-full items-center gap-inline">
      <span className={cn("truncate", linkText)}>{linkLabel(url)}</span>
      <ExternalLinkIcon className="size-icon shrink-0 row-rest:invisible" aria-hidden />
    </a>
  );
}

export function UrlCell({ value, plain }: FieldCellProps<"url">) {
  const stored = text(value);
  if (!stored) return null;
  return plain ? <span title={stored}>{linkLabel(stored)}</span> : <UrlLink url={stored} />;
}

export function ContactCell({ field, value, plain }: FieldCellProps<"email" | "phone">) {
  const stored = text(value);
  if (!stored) return null;
  if (plain) return <span title={stored}>{stored}</span>;
  return (
    <a href={contactHref(field.kind, stored)} rel="noreferrer" title={stored} className="underline-offset-4 hover:underline">
      {stored}
    </a>
  );
}

export interface OptionSource {
  definition: OptionListDefinition;
  options: Omit<LoadingQuery<readonly Option[]>, "refetch">;
  hexOf: (color: string) => string | undefined;
}

export const OptionSources = createContext<((list: OptionListRef) => OptionSource) | null>(null);

function useOwnOptionSource(list: OptionListRef): OptionSource {
  const definition = useListDefinition(list);
  return { definition, options: useOptionList(definition), hexOf: useOptionHex(definition) };
}

function OwnOptionCell(props: FieldCellProps<"singleOption" | "multiOption">) {
  return <OptionValue {...props} source={useOwnOptionSource(props.field.list)} />;
}

export function OptionCell(props: FieldCellProps<"singleOption" | "multiOption">) {
  const sourceOf = useContext(OptionSources);
  return sourceOf ? <OptionValue {...props} source={sourceOf(props.field.list)} /> : <OwnOptionCell {...props} />;
}

function OptionValue({ value, plain, colorless, dotless, source: { definition, options, hexOf } }: FieldCellProps<"singleOption" | "multiOption"> & { source: OptionSource }) {
  const ids = idsOf(value);
  if (ids.length === 0) return null;
  if (options.data === undefined) {
    if (loadFailure(options)) return <span className="text-faint">{copy.optionLists.picker.notLoaded}</span>;
    return <Skeleton aria-busy="true" className="h-loading-line w-loading-value max-w-full" />;
  }
  const chosen = options.data.filter((option) => ids.includes(option.id));
  const names = chosen.map((option) => option.name).join(", ");
  if (colorless || dotless || !isColored(definition)) return names;
  const [only] = chosen;
  if (chosen.length === 1 && only) return <ColorOption name={only.name} hex={hexOf(only.color)} />;
  if (plain) return names;
  return <BadgeLine dots items={chosen.map((option) => ({ id: option.id, name: option.name, hex: hexOf(option.color) }))} />;
}

export function RelationCell({ value, related, plain }: FieldCellProps<"relation" | "recordLinks">) {
  const records = idsOf(value).flatMap((id) => (related?.[id] ? [related[id]] : []));
  if (records.length === 0) return null;
  const joined = records.map((record) => record.oneLine).join(", ");
  if (plain || records.length === 1) return <span title={joined}>{joined}</span>;
  return <NameLine records={records} />;
}

function NameLine({ records }: { records: readonly RelatedRecord[] }) {
  return (
    <div data-slot="name-line" className="h-full">
      <OverflowList
        items={records}
        getKey={(record) => record.id}
        renderItem={(record) => (
          <span className="flex min-w-0">
            <span className="truncate" title={record.oneLine}>
              {record.oneLine}
            </span>
            <span aria-hidden data-name-sep="">
              ,
            </span>
          </span>
        )}
        renderMore={(hidden) => (
          <HiddenNames names={hidden.map((record) => record.oneLine)}>
            <span aria-hidden data-more-count="" className="text-muted-foreground">{`+${hidden.length}`}</span>
          </HiddenNames>
        )}
      />
    </div>
  );
}
