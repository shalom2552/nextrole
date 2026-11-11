import { type DeclaredFieldKind, type FieldOfKind, optionListDefinition } from "@jobtracker/shared";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useOptionList } from "../../option-lists/api";
import { useOptionHex } from "../../option-lists/colors";
import { OptionBadge } from "../../option-lists/OptionBadge";
import { contactHref, shortAddress } from "./href";

export interface FieldCellProps<K extends DeclaredFieldKind> {
  field: FieldOfKind<K>;
  value: unknown;
}

export type FieldCell<K extends DeclaredFieldKind> = (props: FieldCellProps<K>) => ReactNode;

const text = (value: unknown) => (typeof value === "string" ? value : null);

export function TextCell({ value }: FieldCellProps<"text" | "longText">) {
  return <span className="line-clamp-2">{text(value)}</span>;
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
  return value === true ? <CheckIcon className="size-4" aria-label={field.label} /> : null;
}

export function ContactCell({ field, value }: FieldCellProps<"url" | "email" | "phone">) {
  const stored = text(value);
  if (!stored) return null;
  return (
    <a
      href={contactHref(field.kind, stored)}
      target={field.kind === "url" ? "_blank" : undefined}
      rel="noreferrer"
      className="underline-offset-4 hover:underline"
    >
      {field.kind === "url" ? shortAddress(stored) : stored}
    </a>
  );
}

function OptionBadges({ field, ids }: { field: FieldOfKind<"singleOption" | "multiOption">; ids: readonly string[] }) {
  const definition = optionListDefinition(field.list);
  const options = useOptionList(definition);
  const hexOf = useOptionHex(definition);
  const chosen = (options.data ?? []).filter((option) => ids.includes(option.id));
  return (
    <span className="flex flex-wrap gap-1">
      {chosen.map((option) => (
        <OptionBadge key={option.id} name={option.name} hex={hexOf(option.color)} />
      ))}
    </span>
  );
}

export function SingleOptionCell({ field, value }: FieldCellProps<"singleOption">) {
  return typeof value === "string" ? <OptionBadges field={field} ids={[value]} /> : null;
}

export function MultiOptionCell({ field, value }: FieldCellProps<"multiOption">) {
  return Array.isArray(value) && value.length > 0 ? <OptionBadges field={field} ids={value} /> : null;
}
