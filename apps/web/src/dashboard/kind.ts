import { hideEmptyKey, type Width } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { LoadingQuery } from "../api/query-client";

export type WidgetOptionValues = Readonly<Record<string, unknown>>;

interface WidgetChoice<Value> {
  value: Value;
  label: string;
  icon?: LucideIcon;
}

export interface WidgetChoiceGroup<Value> {
  key: string;
  heading: string;
  choices: readonly WidgetChoice<Value>[];
  empty?: { label: string; to: string };
}

export interface WidgetPickOption<Value> {
  label: string;
  choices: readonly WidgetChoice<Value>[];
  default: NoInfer<Value>;
  useWords?(options: WidgetOptionValues): ((value: unknown) => string) | undefined;
}

interface WidgetValueOption<Value> {
  read(stored: unknown): Value;
}

export interface WidgetQueryOption<Value> extends WidgetValueOption<Value> {
  label: string;
  title: string;
  search: string;
  loadError: string;
  ask?: true;
  useChoices(): LoadingQuery<readonly WidgetChoiceGroup<Value>[]>;
}

interface WidgetPickerProps<Value> {
  value: Value | undefined;
  touch: boolean;
  onPick(value: Value, made?: boolean): void;
}

export interface WidgetPickerOption<Value> extends WidgetValueOption<Value> {
  title: string;
  ask?: true;
  Picker(props: WidgetPickerProps<Value>): ReactNode;
}

export type WidgetOption<Value = unknown> = WidgetPickOption<Value> | WidgetQueryOption<Value> | WidgetPickerOption<Value> | WidgetValueOption<Value>;

export const isPickOption = (option: WidgetOption): option is WidgetPickOption<unknown> => "choices" in option;

export const isQueryOption = (option: WidgetOption): option is WidgetQueryOption<unknown> => "useChoices" in option;

export const isPickerOption = (option: WidgetOption): option is WidgetPickerOption<unknown> => "Picker" in option;

export type WindowOption = WidgetQueryOption<unknown> | WidgetPickerOption<unknown>;

export const isWindowOption = (option: WidgetOption): option is WindowOption => isQueryOption(option) || isPickerOption(option);

export type AskedOption = [string, WindowOption];

export function askedOption(kind: WidgetKind): AskedOption | undefined {
  const options: Readonly<Record<string, WidgetOption>> = kind.options;
  for (const [key, option] of Object.entries(options)) if (isWindowOption(option) && option.ask) return [key, option];
  return undefined;
}

interface WidgetWords {
  readonly title: string;
  readonly description: string;
}

export interface WidgetBodyProps<Values extends WidgetOptionValues = WidgetOptionValues> {
  widgetId: string;
  title: string;
  options: Values;
  save(values: Partial<Values>): Promise<void>;
  openMenu(option?: string): void;
}

export interface WidgetMenuProps<Values extends WidgetOptionValues = WidgetOptionValues> extends WidgetBodyProps<Values> {
  touch: boolean;
  cardItems: ReactNode;
  cardFooter: ReactNode;
  close(): void;
  openOption(option: string): void;
}

export interface WidgetKind<Values extends WidgetOptionValues = WidgetOptionValues> {
  slug: string;
  icon: LucideIcon;
  words: WidgetWords;
  width: Width;
  several: boolean;
  rank: number;
  hidesWhenEmpty?: true;
  options: { readonly [Key in keyof Values]: WidgetOption<Values[Key]> };
  useTint?(options: Values): string | undefined;
  useIcon?(options: Values): LucideIcon | undefined;
  Heading?(props: WidgetBodyProps<Values>): ReactNode;
  Action?(props: WidgetBodyProps<Values>): ReactNode;
  Menu?(props: WidgetMenuProps<Values>): ReactNode;
  Body(props: WidgetBodyProps<Values>): ReactNode;
}

export const hidesWhenEmpty = (kind: WidgetKind, stored: Readonly<Record<string, unknown>>): boolean => kind.hidesWhenEmpty === true && stored[hideEmptyKey] === true;

export const defineWidgetKind = <const Values extends WidgetOptionValues>(kind: WidgetKind<Values>): WidgetKind<Values> => kind;

export function readOptions(kind: WidgetKind, stored: Readonly<Record<string, unknown>>): WidgetOptionValues {
  return Object.fromEntries(
    Object.entries(kind.options).map(([key, option]) => [
      key,
      isPickOption(option) ? (option.choices.find((choice) => choice.value === stored[key])?.value ?? option.default) : option.read(stored[key]),
    ]),
  );
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedOptions(stored: Readonly<Record<string, unknown>>, read: WidgetOptionValues, values: Readonly<Record<string, unknown>>): Record<string, unknown> | null {
  const changed = Object.entries(values).filter(([key, value]) => !sameValue(Object.hasOwn(stored, key) ? stored[key] : read[key], value));
  return changed.length === 0 ? null : Object.fromEntries(changed);
}

type OptionsSave = (values: Readonly<Record<string, unknown>>) => Promise<void>;

export function savingChanges(stored: Readonly<Record<string, unknown>>, read: WidgetOptionValues, save: OptionsSave): OptionsSave {
  return (values) => {
    const changed = changedOptions(stored, read, values);
    return changed ? save(changed) : Promise.resolve();
  };
}
