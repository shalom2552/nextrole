import { type DeclaredFieldKind, type FieldOfKind, parseSalary, type RelatedRecord, salaryPeriods } from "@nextrole/shared";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { loadFailure } from "../../api/query-client";
import { optionsNotLoaded, useListDefinition, useOptionList } from "../../option-lists/api";
import { isColored, useOptionHex } from "../../option-lists/colors";
import { BadgeLine, ColorOption } from "../../option-lists/OptionBadge";
import { formatDay } from "./day";
import { idsOf } from "./equals";
import { contactHref, linkLabel, linkText } from "./href";

interface FieldCellProps<K extends DeclaredFieldKind> {
  field: FieldOfKind<K>;
  value: unknown;
  plain?: boolean;
  related?: Record<string, RelatedRecord>;
}

export type FieldCell<K extends DeclaredFieldKind> = (props: FieldCellProps<K>) => ReactNode;

const text = (value: unknown) => (typeof value === "string" ? value : null);

export function TextCell({ value }: FieldCellProps<"text" | "longText">) {
  const stored = text(value);
  return stored && <span title={stored}>{stored}</span>;
}

export function NumberCell({ value }: FieldCellProps<"number">) {
  return typeof value === "number" ? value.toLocaleString() : null;
}

export function SalaryCell({ field, value }: FieldCellProps<"salary">) {
  const parsed = parseSalary(field.label, value);
  if (!parsed.ok || !parsed.value) return null;
  const { amount, period } = parsed.value;
  const per = salaryPeriods.values.find((entry) => entry.value === period)?.label.toLowerCase();
  const shown = `${amount.toLocaleString()} ${per}`;
  return <span title={shown}>{shown}</span>;
}

export function DateCell({ field, value }: FieldCellProps<"date">) {
  if (typeof value !== "string") return null;
  if (field.time) return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return formatDay(value);
}

export function CheckboxCell({ field, value }: FieldCellProps<"checkbox">) {
  return value === true ? <CheckIcon role="img" className="size-icon" aria-label={field.label} /> : null;
}

function UrlLink({ url }: { url: string }) {
  return (
    <a href={contactHref("url", url)} target="_blank" rel="noreferrer" title={url} className="inline-flex max-w-full items-center gap-inline">
      <span className={cn("truncate", linkText)}>{linkLabel(url)}</span>
      <ExternalLinkIcon className="size-icon shrink-0 row-rest:invisible" aria-hidden />
    </a>
  );
}

// A stacked row opens its record, so its address is text, not a second link.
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

// A color shows as a dot before the name, as the design draws a Stage, so a list with its color off is plain text. A set value whose list is not in shows
// that it is loading or failed, never an empty cell, as the record page's picker does.
export function OptionCell({ field, value, plain }: FieldCellProps<"singleOption" | "multiOption">) {
  const definition = useListDefinition(field.list);
  const options = useOptionList(definition);
  const hexOf = useOptionHex(definition);
  const ids = idsOf(value);
  if (ids.length === 0) return null;
  if (options.data === undefined) {
    if (loadFailure(options)) return <span className="text-faint">{optionsNotLoaded}</span>;
    return <Skeleton aria-busy="true" className="h-loading-line w-loading-value max-w-full" />;
  }
  const chosen = options.data.filter((option) => ids.includes(option.id));
  if (plain || !isColored(definition)) return chosen.map((option) => option.name).join(", ");
  const [only] = chosen;
  if (chosen.length === 1 && only) return <ColorOption name={only.name} hex={hexOf(only.color)} />;
  return <BadgeLine dots items={chosen.map((option) => ({ id: option.id, name: option.name, hex: hexOf(option.color) }))} />;
}

export function RelationCell({ value, related, plain }: FieldCellProps<"relation">) {
  const records = idsOf(value).flatMap((id) => (related?.[id] ? [related[id]] : []));
  if (records.length === 0) return null;
  const joined = records.map((record) => record.title).join(", ");
  if (plain || records.length === 1) return <span title={joined}>{joined}</span>;
  return <BadgeLine items={records.map((record) => ({ id: record.id, name: record.title, hex: undefined }))} />;
}
