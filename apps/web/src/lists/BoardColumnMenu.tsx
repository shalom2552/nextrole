import { copy, type EntityRecord, groupKeyOf, type Option, type OptionListDefinition, type SelectSetting } from "@nextrole/shared";
import { ArrowLeftIcon, ArrowRightIcon, EyeOffIcon, PaletteIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { type FocusEvent, type KeyboardEvent, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { focusLost } from "@/lib/focus-lost";
import { failedBecause } from "../api/client";
import { type Action, type MenuEntry, MoreMenu } from "../components/Actions";
import { InlineField } from "../components/InlineField";
import { Kanban, type KanbanColumn, type KanbanProps } from "../components/Kanban";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DraftDeleteDialog } from "../option-lists/DeleteOptionDialog";
import { editListAction } from "../option-lists/edit-list-action";
import { ColorDot } from "../option-lists/OptionBadge";
import { PaletteSurface } from "../option-lists/PalettePicker";
import { type OptionListDraft, type OptionRow, useOptionListDraft } from "../option-lists/use-option-list-draft";
import { showErrorToast, showMessageToast } from "../undo/undo";

type Column = KanbanColumn<EntityRecord>;

type MenuKanbanProps = KanbanProps<EntityRecord> & {
  list: OptionListDefinition | undefined;
  onToggleHidden: (key: string) => void;
};

interface FocusWish {
  key: string;
  removedAt?: number;
}

const menuButton = (key: string) => document.querySelector<HTMLElement>(`[data-slot=kanban] [data-column-menu="${CSS.escape(key)}"]`);

const lines = (joined: string) => (joined ? joined.split("\n") : []);

function focusMenu(key: string | undefined) {
  const button = key === undefined ? null : menuButton(key);
  if (!button) return;
  button.focus({ preventScroll: true });
  button.closest("[data-slot=kanban-column]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function useColumnFocus(shown: readonly string[], all: readonly string[]) {
  const [wish, setWish] = useState<FocusWish | null>(null);
  const joined = shown.join("\n");
  const allJoined = all.join("\n");
  const allHidden = useRef(false);
  useLayoutEffect(() => {
    const keys = lines(joined);
    if (allHidden.current && keys.length > 0 && focusLost()) focusMenu(keys[0]);
    allHidden.current = keys.length === 0 && allJoined !== "";
  }, [joined, allJoined]);
  useLayoutEffect(() => {
    if (!wish) return;
    const keys = lines(joined);
    const waits = wish.removedAt === undefined ? !keys.includes(wish.key) && lines(allJoined).includes(wish.key) : keys.includes(wish.key);
    if (waits) return;
    setWish(null);
    focusMenu(wish.removedAt === undefined ? wish.key : keys[Math.min(wish.removedAt, keys.length - 1)]);
  }, [wish, joined, allJoined]);
  return {
    focusOn: (key: string) => setWish({ key }),
    focusNext: (key: string) => setWish({ key, removedAt: shown.indexOf(key) }),
  };
}

type ColumnFocus = ReturnType<typeof useColumnFocus>;

const renameBox = () => document.querySelector<HTMLTextAreaElement>("[data-column-rename] textarea");

function focusRename() {
  const box = renameBox();
  box?.focus();
  box?.select();
}

const shownKeys = (columns: readonly Column[] | undefined) => (columns ?? []).filter((column) => !column.hidden).map((column) => groupKeyOf(column.key));

const allKeys = (columns: readonly Column[] | undefined) => (columns ?? []).map((column) => groupKeyOf(column.key));

function ColumnMenu({ column, actions }: { column: Column; actions: readonly MenuEntry[] }) {
  return <MoreMenu actions={actions} label={copy.lists.board.columnActions(column.label)} look="ghost" trigger={{ "data-column-menu": groupKeyOf(column.key), "data-edge": "end" }} />;
}

export function MenuKanban({ list, ...props }: MenuKanbanProps) {
  return list ? <OptionKanban list={list} {...props} /> : <HideKanban {...props} />;
}

function hideAction(key: string, onToggleHidden: (key: string) => void, { focusNext }: ColumnFocus): Action {
  return {
    label: copy.lists.board.hide,
    icon: EyeOffIcon,
    onClick: () => onToggleHidden(key),
    afterClose: () => focusNext(key),
  };
}

function HideKanban({ columns, onToggleHidden, ...props }: Omit<MenuKanbanProps, "list">) {
  const focus = useColumnFocus(shownKeys(columns.data), allKeys(columns.data));
  const data = columns.data?.map((column) => ({ ...column, menu: <ColumnMenu column={column} actions={[hideAction(groupKeyOf(column.key), onToggleHidden, focus)]} /> }));
  return <Kanban columns={{ ...columns, data }} {...props} />;
}

function boardOrder(rows: readonly OptionRow[], cached: readonly Option[]): string[] {
  const order = rows.map((row) => row.id);
  cached.forEach((option, index) => {
    if (order.includes(option.id)) return;
    const before = cached.slice(0, index).findLast((one) => order.includes(one.id));
    order.splice(before ? order.indexOf(before.id) + 1 : 0, 0, option.id);
  });
  return order;
}

function OptionKanban({ list, columns, onToggleHidden, ...props }: Omit<MenuKanbanProps, "list"> & { list: OptionListDefinition }) {
  const removing = useRef("");
  const draft = useOptionListDraft(list, { onError: (why) => showMessageToast(failedBecause(copy.lists.board.deleteError(removing.current), why)), refetchOnMount: false });
  const [renaming, setRenaming] = useState<string | null>(null);
  const [coloring, setColoring] = useState<{ id: string; name: string; color: string; opener: HTMLElement } | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const pickedColor = useRef<string | null | undefined>(undefined);
  const { rows, colored, hexOf } = draft;
  const cached = draft.list.data;
  const ordered = useMemo(() => {
    if (!columns.data || rows.length === 0) return columns.data;
    const order = boardOrder(rows, cached ?? []);
    const rank = new Map(order.map((id, index) => [id, index]));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const rankOf = (column: Column) => (column.key === null ? order.length : (rank.get(column.key) ?? -1));
    return columns.data
      .filter((column) => rankOf(column) >= 0)
      .toSorted((a, b) => rankOf(a) - rankOf(b))
      .map((column) => {
        const row = column.key === null ? undefined : byId.get(column.key);
        if (!row) return column;
        const color = colored ? (hexOf(row.color) ?? column.color) : column.color;
        return row.name !== column.label || color !== column.color ? { ...column, label: row.name, color } : column;
      });
  }, [columns.data, rows, cached, colored, hexOf]);
  const shown = shownKeys(ordered);
  const focus = useColumnFocus(shown, allKeys(ordered));
  const options = new Set(rows.map((row) => row.id));
  const neighbor = (key: string, step: 1 | -1) => {
    const at = shown.indexOf(key);
    const side = step < 0 ? shown.slice(0, Math.max(at, 0)).reverse() : shown.slice(at + 1);
    return side.find((one) => options.has(one));
  };
  const nameOf = (key: string) => rows.find((row) => row.id === key)?.name ?? key;
  const move = (key: string, over: string | undefined) => {
    if (over !== undefined) draft.moveTo(key, over).catch((failure: unknown) => showErrorToast(failure, copy.lists.kanban.moveError(nameOf(key))));
  };
  const keepFocus = (key: string) => () => focus.focusOn(key);
  const moveColumn = (key: string | null, over: string | null) => {
    if (key !== null && over !== null) move(key, over);
  };
  const choose = (row: OptionRow, extraKey: string, value: string) => {
    draft.update(row.id, { extras: { ...row.extras, [extraKey]: value } }, "changed").then(
      (refused) => refused && showMessageToast(`${copy.lists.board.choiceError(row.name)} ${refused}`),
      (failure: unknown) => showErrorToast(failure, copy.lists.board.choiceError(row.name)),
    );
  };
  const chooseColor = (row: OptionRow, opener: HTMLElement) => {
    pickedColor.current = undefined;
    setColoring({ id: row.id, name: row.name, color: row.color, opener });
    setColorOpen(true);
  };
  function afterColorClose() {
    const next = pickedColor.current;
    pickedColor.current = undefined;
    if (!coloring || !next || next === coloring.color) return;
    draft.update(coloring.id, { color: next }).then(
      (refused) => refused && showMessageToast(`${copy.lists.board.choiceError(coloring.name)} ${refused}`),
      (failure: unknown) => showErrorToast(failure, copy.lists.board.choiceError(coloring.name)),
    );
  }
  const confirmDelete = (key: string, replacement: string | undefined) => {
    if (replacement === undefined) return focus.focusNext(key);
    if (ordered?.find((column) => column.key === replacement)?.hidden === "picked") onToggleHidden(replacement);
    focus.focusOn(replacement);
  };
  const actionsOf = (column: Column): MenuEntry[] => {
    const key = groupKeyOf(column.key);
    const hide = hideAction(key, onToggleHidden, focus);
    const row = column.key === null ? undefined : rows.find((one) => one.id === column.key && !one.adding);
    if (!row) return [hide];
    const left = neighbor(key, -1);
    const right = neighbor(key, 1);
    const choices = Object.entries(list.extras).flatMap(([extraKey, extra]): MenuEntry[] => {
      if (extra.kind !== "select") return [];
      const select = extra as SelectSetting;
      return [
        {
          label: select.label,
          choices: select.options,
          value: String(row.extras[extraKey] ?? select.default),
          separated: true,
          onChoose: (value) => choose(row, extraKey, value),
        },
      ];
    });
    let removal: ReturnType<OptionListDraft["remove"]> | undefined;
    return [
      { label: copy.lists.board.rename, icon: PencilIcon, onClick: () => setRenaming(row.id), afterClose: focusRename },
      ...(colored ? [{ label: copy.optionLists.colors.change, icon: PaletteIcon, afterClose: (opener: HTMLElement) => chooseColor(row, opener) }] : []),
      ...choices,
      { label: copy.lists.board.moveLeft, icon: ArrowLeftIcon, disabled: !left, separated: true, onClick: () => move(key, left), afterClose: keepFocus(key) },
      { label: copy.lists.board.moveRight, icon: ArrowRightIcon, disabled: !right, onClick: () => move(key, right), afterClose: keepFocus(key) },
      hide,
      { ...editListAction(list), separated: true },
      {
        label: copy.common.delete,
        icon: Trash2Icon,
        variant: "destructive",
        separated: true,
        onClick: () => {
          removing.current = row.name;
          removal = draft.remove(row);
        },
        afterClose: () =>
          void removal?.then((outcome) => {
            if (outcome === "deleted") focus.focusNext(key);
            if (outcome === "failed") focus.focusOn(key);
          }),
      },
    ];
  };
  const data = ordered?.map((column) => ({
    ...column,
    movable: column.key !== null && options.has(column.key),
    menu: <ColumnMenu column={column} actions={actionsOf(column)} />,
    ...(column.key !== null &&
      renaming === column.key && {
        editor: (
          <ColumnRename
            draft={draft}
            id={column.key}
            name={column.label}
            color={column.color}
            close={() => {
              setRenaming(null);
              const active = document.activeElement;
              if (active === null || active === document.body || active.closest("[data-column-rename]")) focus.focusOn(column.key as string);
            }}
          />
        ),
      }),
  }));
  const deleting = draft.deleting?.option.id;
  return (
    <>
      <Kanban columns={{ ...columns, data }} onMoveColumn={moveColumn} {...props} />
      <DraftDeleteDialog
        draft={draft}
        onCancel={() => deleting !== undefined && focus.focusOn(deleting)}
        onConfirm={(choice) => deleting !== undefined && confirmDelete(deleting, choice.replacement)}
      />
      {coloring && (
        <PaletteSurface
          open={colorOpen}
          onOpenChange={setColorOpen}
          anchor={coloring.opener}
          align="end"
          afterClose={afterColorClose}
          value={coloring.color}
          withNone={false}
          onPick={(next) => {
            pickedColor.current = next;
          }}
        />
      )}
    </>
  );
}

interface ColumnRenameProps {
  draft: OptionListDraft;
  id: string;
  name: string;
  color: string | undefined;
  close: () => void;
}

function ColumnRename({ draft, id, name, color, close }: ColumnRenameProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const select = useCallback((node: HTMLTextAreaElement | null) => {
    input.current = node;
    node?.focus();
    node?.select();
  }, []);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") close();
  }
  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget) && input.current?.value === name) close();
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape and focus leaving the name box inside.
    <div data-column-rename="" className="min-w-0 flex-1" onKeyDown={onKeyDown} onBlur={onBlur}>
      <InlineField
        value={name}
        check={(next) => draft.refusal(id, { name: next })}
        onSave={async (next) => {
          const failure = await draft.update(id, { name: next });
          if (!failure) close();
          return failure;
        }}
      >
        {(field) => (
          <div className="flex min-h-kanban-head items-center gap-group-gap">
            {color !== undefined && <ColorDot hex={color} className="size-group-dot" />}
            <LineInput
              ref={select}
              id={field.id}
              {...nativeInput.text}
              name={inputName(draft.definition.slug, "column-name")}
              aria-label={copy.optionLists.name}
              value={field.value}
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              className="-ms-input-x text-group"
              onChange={(event) => field.onChange(event.target.value)}
            />
          </div>
        )}
      </InlineField>
    </div>
  );
}
