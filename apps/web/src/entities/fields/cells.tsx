import { type DeclaredFieldKind, type FieldOfKind, type Option, type OptionListDefinition, type OptionListRef, parseSalary, type RelatedRecord, salaryText } from "@nextrole/shared";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { type LoadingQuery, loadFailure } from "../../api/query-client";
import { HiddenNames, OverflowList } from "../../components/OverflowList";
import { optionsNotLoaded, useListDefinition, useOptionList } from "../../option-lists/api";
import { isColored, useOptionHex } from "../../option-lists/colors";
import { BadgeLine, ColorOption } from "../../option-lists/OptionBadge";
import { formatDay, formatInstant } from "./day";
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
  const shown = salaryText(parsed.value);
  return <span title={shown}>{shown}</span>;
}

export function DateCell({ field, value }: FieldCellProps<"date">) {
  if (typeof value !== "string") return null;
  if (field.time) return formatInstant(value);
  return formatDay(value);
}

export function CheckboxCell({ field, value }: FieldCellProps<"checkbox">) {
  // Centered on the line box: on the text's baseline the glyph would sit high in a table row.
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

// What an option cell needs of its list: its definition, its options and their colors.
export interface OptionSource {
  definition: OptionListDefinition;
  options: Omit<LoadingQuery<readonly Option[]>, "refetch">;
  hexOf: (color: string) => string | undefined;
}

// A list hands its cells their option lists from its own reads. Three queries per cell were thousands of observers on
// a long list, each refetching as its row mounted after the first answer.
export const OptionSources = createContext<((list: OptionListRef) => OptionSource) | null>(null);

function useOwnOptionSource(list: OptionListRef): OptionSource {
  const definition = useListDefinition(list);
  return { definition, options: useOptionList(definition), hexOf: useOptionHex(definition) };
}

function OwnOptionCell(props: FieldCellProps<"singleOption" | "multiOption">) {
  return <OptionValue {...props} source={useOwnOptionSource(props.field.list)} />;
}

// A color shows as a dot before the name, as the design draws a Stage, so a list with its color off is plain text. A set value whose list is not in shows
// that it is loading or failed, never an empty cell, as the record page's picker does.
export function OptionCell(props: FieldCellProps<"singleOption" | "multiOption">) {
  const sourceOf = useContext(OptionSources);
  return sourceOf ? <OptionValue {...props} source={sourceOf(props.field.list)} /> : <OwnOptionCell {...props} />;
}

function OptionValue({ value, plain, source: { definition, options, hexOf } }: FieldCellProps<"singleOption" | "multiOption"> & { source: OptionSource }) {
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
  const joined = records.map((record) => record.oneLine).join(", ");
  if (plain || records.length === 1) return <span title={joined}>{joined}</span>;
  return <NameLine records={records} />;
}

// Record names as plain text, as option names are: as many as fit, then "+N" naming the rest on hover and to a screen
// reader. The comma after the last name shown is hidden in `index.css`.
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
