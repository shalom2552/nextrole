import { type DeclaredFieldKind, type FieldOfKind, type Option, optionListDefinition } from "@jobtracker/shared";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OverflowList } from "../../components/OverflowList";
import { useOptionList } from "../../option-lists/api";
import { useOptionHex } from "../../option-lists/colors";
import { OptionBadge } from "../../option-lists/OptionBadge";
import { contactHref, hostname } from "./href";

export interface FieldCellProps<K extends DeclaredFieldKind> {
  field: FieldOfKind<K>;
  value: unknown;
  // Option values as plain text instead of badges, for the phone list's right-hand facts.
  plain?: boolean;
}

// One line, always: rows keep one height. Text truncates in its column; option lists collapse.
export type FieldCell<K extends DeclaredFieldKind> = (props: FieldCellProps<K>) => ReactNode;

const text = (value: unknown) => (typeof value === "string" ? value : null);

export function TextCell({ value }: FieldCellProps<"text" | "longText">) {
  const stored = text(value);
  return stored && <span title={stored}>{stored}</span>;
}

export function NumberCell({ value }: FieldCellProps<"number">) {
  return typeof value === "number" ? value.toLocaleString() : null;
}

export function DateCell({ field, value }: FieldCellProps<"date">) {
  if (typeof value !== "string") return null;
  if (field.time) return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function CheckboxCell({ field, value }: FieldCellProps<"checkbox">) {
  return value === true ? <CheckIcon className="size-icon" aria-label={field.label} /> : null;
}

// A web address as its host and an external-link icon, the full address on hover; opens in a new tab. Shared by the
// record display and the list cell.
export function UrlLink({ url }: { url: string }) {
  return (
    <a href={contactHref("url", url)} target="_blank" rel="noreferrer" title={url} className="inline-flex max-w-full items-center gap-inline">
      <span className="truncate">{hostname(url)}</span>
      <ExternalLinkIcon className="size-icon shrink-0" aria-hidden />
    </a>
  );
}

export function UrlCell({ value }: FieldCellProps<"url">) {
  const stored = text(value);
  return stored && <UrlLink url={stored} />;
}

export function ContactCell({ field, value }: FieldCellProps<"email" | "phone">) {
  const stored = text(value);
  if (!stored) return null;
  return (
    <a href={contactHref(field.kind, stored)} rel="noreferrer" title={stored} className="underline-offset-4 hover:underline">
      {stored}
    </a>
  );
}

type OptionField = FieldOfKind<"singleOption" | "multiOption">;

// The chosen options in the list's order.
function useChosenOptions(field: OptionField, ids: readonly string[]) {
  const definition = optionListDefinition(field.list);
  const options = useOptionList(definition);
  const hexOf = useOptionHex(definition);
  return { chosen: (options.data ?? []).filter((option) => ids.includes(option.id)), hexOf };
}

// As many badges as fit the column, then "+N" naming the rest on hover.
function OptionBadgeLine({ field, ids }: { field: OptionField; ids: readonly string[] }) {
  const { chosen, hexOf } = useChosenOptions(field, ids);
  return (
    <OverflowList
      items={chosen}
      getKey={(option: Option) => option.id}
      renderItem={(option) => <OptionBadge name={option.name} hex={hexOf(option.color)} />}
      renderMore={(hidden) => (
        <Tooltip>
          <TooltipTrigger asChild>
            <OptionBadge name={`+${hidden.length}`} hex={undefined} />
          </TooltipTrigger>
          <TooltipContent>{hidden.map((option) => option.name).join(", ")}</TooltipContent>
        </Tooltip>
      )}
    />
  );
}

// A single or multi option value as the ids it holds.
function optionIds(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value : [];
}

function OptionText({ field, ids }: { field: OptionField; ids: readonly string[] }) {
  const { chosen } = useChosenOptions(field, ids);
  return chosen.map((option) => option.name).join(", ");
}

export function OptionCell({ field, value, plain }: FieldCellProps<"singleOption" | "multiOption">) {
  const ids = optionIds(value);
  if (ids.length === 0) return null;
  return plain ? <OptionText field={field} ids={ids} /> : <OptionBadgeLine field={field} ids={ids} />;
}
