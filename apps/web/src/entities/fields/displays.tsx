import type { DeclaredFieldKind, RichTextDoc } from "@jobtracker/shared";
import type { ReactNode } from "react";
import { RichTextView } from "../../components/rich-text/RichTextView";
import { OptionBadge } from "../../option-lists/OptionBadge";
import { type FieldCellProps, optionIds, text, useChosenOptions } from "./cells";
import { contactHref } from "./href";

// The full value on a record's page; empty values never reach it (the page shows "Empty").
export type FieldDisplay<K extends DeclaredFieldKind> = (props: FieldCellProps<K>) => ReactNode;

export function TextDisplay({ value }: FieldCellProps<"text">) {
  return <span className="break-words">{text(value)}</span>;
}

export function LongTextDisplay({ value }: FieldCellProps<"longText">) {
  return <p className="break-words whitespace-pre-line">{text(value)}</p>;
}

export function RichTextDisplay({ field, value }: FieldCellProps<"richText">) {
  return <RichTextView label={field.label} value={(value as RichTextDoc | null) ?? null} />;
}

export function CheckboxDisplay({ value }: FieldCellProps<"checkbox">) {
  return value === true ? "Yes" : "No";
}

export function ContactDisplay({ field, value }: FieldCellProps<"url" | "email" | "phone">) {
  const stored = text(value);
  if (!stored) return null;
  return (
    <a
      href={contactHref(field.kind, stored)}
      target={field.kind === "url" ? "_blank" : undefined}
      rel="noreferrer"
      className="break-all underline underline-offset-4"
    >
      {stored}
    </a>
  );
}

export function OptionDisplay({ field, value }: FieldCellProps<"singleOption" | "multiOption">) {
  const { chosen, hexOf } = useChosenOptions(field, optionIds(value));
  return (
    <span className="flex flex-wrap gap-1">
      {chosen.map((option) => (
        <OptionBadge key={option.id} name={option.name} hex={hexOf(option.color)} />
      ))}
    </span>
  );
}

// What counts as no value. A checkbox always has one.
export function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
}
