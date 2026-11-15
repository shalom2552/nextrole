import type { DeclaredFieldKind, FieldOfKind, Option, RelatedRecord } from "@jobtracker/shared";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OverflowList } from "../../components/OverflowList";
import { useListDefinition, useOptionList } from "../../option-lists/api";
import { useListColored, useOptionHex } from "../../option-lists/colors";
import { OptionBadge } from "../../option-lists/OptionBadge";
import { contactHref, linkLabel } from "./href";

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

export function DateCell({ field, value }: FieldCellProps<"date">) {
  if (typeof value !== "string") return null;
  if (field.time) return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function CheckboxCell({ field, value }: FieldCellProps<"checkbox">) {
  return value === true ? <CheckIcon className="size-icon" aria-label={field.label} /> : null;
}

export function UrlLink({ url }: { url: string }) {
  return (
    <a href={contactHref("url", url)} target="_blank" rel="noreferrer" title={url} className="inline-flex max-w-full items-center gap-inline">
      <span className="truncate">{linkLabel(url)}</span>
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

function useChosenOptions(field: OptionField, ids: readonly string[]) {
  const definition = useListDefinition(field.list);
  const options = useOptionList(definition);
  const hexOf = useOptionHex(definition);
  return { chosen: (options.data ?? []).filter((option) => ids.includes(option.id)), hexOf };
}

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

function optionIds(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value : [];
}

function OptionText({ field, ids }: { field: OptionField; ids: readonly string[] }) {
  const { chosen } = useChosenOptions(field, ids);
  return chosen.map((option) => option.name).join(", ");
}

// A badge exists to carry a color, so a list with its color off is plain text.
export function OptionCell({ field, value, plain }: FieldCellProps<"singleOption" | "multiOption">) {
  const definition = useListDefinition(field.list);
  const colored = useListColored(definition);
  const ids = optionIds(value);
  if (ids.length === 0) return null;
  return plain || !colored ? <OptionText field={field} ids={ids} /> : <OptionBadgeLine field={field} ids={ids} />;
}
