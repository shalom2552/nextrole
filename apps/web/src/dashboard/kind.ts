import type { WidgetSpan } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type WidgetOptionValues = Readonly<Record<string, unknown>>;

export interface WidgetChoice<Value> {
  value: Value;
  label: string;
}

export interface WidgetPickOption<Value> {
  label: string;
  choices: readonly WidgetChoice<Value>[];
  default: NoInfer<Value>;
}

export interface WidgetValueOption<Value> {
  read(stored: unknown): Value;
}

export type WidgetOption<Value = unknown> = WidgetPickOption<Value> | WidgetValueOption<Value>;

export const isPickOption = (option: WidgetOption): option is WidgetPickOption<unknown> => "choices" in option;

export interface WidgetWords {
  readonly title: string;
  readonly description: string;
}

export interface WidgetBodyProps<Values extends WidgetOptionValues = WidgetOptionValues> {
  widgetId: string;
  title: string;
  options: Values;
  save(values: Partial<Values>): Promise<null>;
}

export interface WidgetMenuProps<Values extends WidgetOptionValues = WidgetOptionValues> extends WidgetBodyProps<Values> {
  touch: boolean;
  close(): void;
}

export interface WidgetKind<Values extends WidgetOptionValues = WidgetOptionValues> {
  slug: string;
  icon: LucideIcon;
  words: WidgetWords;
  span: WidgetSpan;
  several: boolean;
  opensOnAdd?: true;
  options: { readonly [Key in keyof Values]: WidgetOption<Values[Key]> };
  useTitle?(options: Values): string | undefined;
  useTint?(options: Values): string | undefined;
  Heading?(props: WidgetBodyProps<Values>): ReactNode;
  Menu?(props: WidgetMenuProps<Values>): ReactNode;
  Body(props: WidgetBodyProps<Values>): ReactNode;
}

export const defineWidgetKind = <const Values extends WidgetOptionValues>(kind: WidgetKind<Values>): WidgetKind<Values> => kind;

export function readOptions(kind: WidgetKind, stored: Readonly<Record<string, unknown>>): WidgetOptionValues {
  return Object.fromEntries(
    Object.entries(kind.options).map(([key, option]) => [
      key,
      isPickOption(option) ? (option.choices.find((choice) => choice.value === stored[key])?.value ?? option.default) : option.read(stored[key]),
    ]),
  );
}
