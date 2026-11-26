import type { WidgetSpan } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type WidgetOptionValue = string | number;

export type WidgetOptionValues = Readonly<Record<string, WidgetOptionValue>>;

export interface WidgetChoice<Value extends WidgetOptionValue = WidgetOptionValue> {
  value: Value;
  label: string;
}

export interface WidgetOption<Value extends WidgetOptionValue = WidgetOptionValue> {
  label: string;
  choices: readonly WidgetChoice<Value>[];
  default: NoInfer<Value>;
}

export interface WidgetWords {
  title: string;
  description: string;
}

export interface WidgetBodyProps<Values extends WidgetOptionValues = WidgetOptionValues> {
  options: Values;
}

export interface WidgetKind<Values extends WidgetOptionValues = WidgetOptionValues> {
  slug: string;
  icon: LucideIcon;
  words: WidgetWords;
  span: WidgetSpan;
  several: boolean;
  options: { readonly [Key in keyof Values]: WidgetOption<Values[Key]> };
  title?(options: Values): string;
  Body(props: WidgetBodyProps<Values>): ReactNode;
}

export const defineWidgetKind = <const Values extends WidgetOptionValues>(kind: WidgetKind<Values>): WidgetKind<Values> => kind;

export function readOptions(kind: WidgetKind, stored: Readonly<Record<string, unknown>>): WidgetOptionValues {
  return Object.fromEntries(
    Object.entries(kind.options).map(([key, option]) => [key, option.choices.find((choice) => choice.value === stored[key])?.value ?? option.default]),
  );
}

export const widgetTitle = (kind: WidgetKind, options: WidgetOptionValues) => kind.title?.(options) ?? kind.words.title;
