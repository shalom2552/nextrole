import type { ListContext, ListField, ListState } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ListChange } from "./use-list-state";

export interface ListControls {
  fields: readonly ListField[];
  state: ListState;
  onChange: (change: ListChange) => void;
  context: ListContext;
}

interface DisplayBox {
  id: string;
  label: string;
  title: string;
  text: string | undefined;
  name: string;
}

export interface ChoiceList extends DisplayBox {
  kind: "choice";
  listLabel: string;
  choices: readonly { value: string; label: string }[];
  checked: string;
  onSelect: (value: string) => void;
}

export interface CheckRow {
  key: string;
  label: string;
  checked: boolean;
  fixed?: boolean;
  color?: string | undefined;
  note?: string | undefined;
}

export interface SwitchSetting {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export interface CheckedList extends DisplayBox {
  kind: "checks";
  rows: readonly CheckRow[];
  onToggle: (key: string) => void;
  action?: { label: string; text: string; icon: LucideIcon; onSelect: () => void } | undefined;
  toggle?: SwitchSetting;
}

export type DisplayList = ChoiceList | CheckedList;
