import { columnFields, copy, groupKeyOf, isDefaultCardFields, isDefaultColumns, type ListField, type ListState, shownCardFields, toggleCardField, toggleColumn, visibleFields } from "@nextrole/shared";
import { EyeIcon, RotateCcwIcon } from "lucide-react";
import { type BoardDisplay, showAllColumns, toggleHidden } from "./board-columns";
import type { CheckedList, CheckRow, ListControls } from "./list-controls";

export function columnsChanged({ columns }: ListState, fields: readonly ListField[]): string | null {
  if (fields.length === 0 || isDefaultColumns(columns, fields)) return null;
  return copy.lists.columns.shown(visibleFields(columns, fields).length, columnFields(fields).length);
}

function boxOf(label: string, shown: number, all: number) {
  const text = copy.lists.columns.boxText(shown, all);
  return { label, text, name: copy.lists.columns.box(label, text) };
}

const checkedCount = (rows: readonly CheckRow[]) => rows.filter((row) => row.checked).length;

export function columnsList({ fields, state: { columns }, onChange }: ListControls): CheckedList {
  const shown = new Set(visibleFields(columns, fields).map((field) => field.key));
  const rows = columnFields(fields).map((field) => ({ key: field.key, label: field.label, checked: shown.has(field.key), fixed: field.title }));
  return {
    kind: "checks",
    id: "columns",
    title: copy.lists.columns.title,
    ...boxOf(copy.lists.columns.title, checkedCount(rows), rows.length),
    rows,
    onToggle: (key) => onChange((state) => ({ columns: toggleColumn(state.columns, fields, key) })),
    action: isDefaultColumns(columns, fields) ? undefined : { label: copy.lists.columns.reset, text: copy.common.reset, icon: RotateCcwIcon, onSelect: () => onChange({ columns: null }) },
  };
}

export function boardColumnsList({ state, onChange }: ListControls, board: BoardDisplay): CheckedList {
  const picked = new Set(state.hiddenColumns);
  return {
    kind: "checks",
    id: "boardColumns",
    title: copy.lists.board.columns,
    ...boxOf(copy.lists.columns.title, board.columns.length - board.hidden, board.columns.length),
    rows: board.columns.map((column) => {
      const key = groupKeyOf(column.key);
      return { key, label: column.label, color: column.color, checked: !picked.has(key), note: column.hidden === "empty" ? copy.lists.board.emptyNote : undefined };
    }),
    onToggle: (key) => onChange((current) => ({ hiddenColumns: toggleHidden(current.hiddenColumns, board, key) })),
    action: board.hidden > 0 ? { label: copy.lists.board.showAll, text: copy.lists.board.showAll, icon: EyeIcon, onSelect: () => onChange(showAllColumns) } : undefined,
    toggle: { label: copy.lists.board.hideEmpty, checked: state.hideEmpty, onChange: (hideEmpty) => onChange({ hideEmpty }) },
  };
}

export function cardFieldsList({ state, onChange }: ListControls, { cards }: BoardDisplay): CheckedList {
  const shown = new Set(shownCardFields(state.cardFields, cards));
  const rows = cards.choices.map((field) => ({ key: field.key, label: field.label, checked: field.title || shown.has(field.key), fixed: field.title }));
  return {
    kind: "checks",
    id: "cardFields",
    title: copy.lists.board.cardFields,
    ...boxOf(copy.lists.board.cardFields, checkedCount(rows), rows.length),
    rows,
    onToggle: (key) => onChange((current) => ({ cardFields: toggleCardField(current.cardFields, cards, key) })),
    action: isDefaultCardFields(state.cardFields, cards)
      ? undefined
      : { label: copy.lists.board.cardFieldsReset, text: copy.common.reset, icon: RotateCcwIcon, onSelect: () => onChange({ cardFields: null }) },
  };
}
