import { copy, type EntityRecord, groupKeyOf, type OptionListDefinition, type SelectSetting } from "@nextrole/shared";
import { ArrowLeftIcon, ArrowRightIcon, EyeOffIcon, PencilIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react";
import { type FocusEvent, type KeyboardEvent, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "../api/client";
import { type Action, type MenuEntry, MoreMenu } from "../components/Actions";
import { InlineField } from "../components/InlineField";
import { Kanban, type KanbanColumn, type KanbanProps } from "../components/Kanban";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DraftDeleteDialog } from "../option-lists/DeleteOptionDialog";
import { ColorDot } from "../option-lists/OptionBadge";
import { fieldsSectionPath, listPagePath } from "../option-lists/paths";
import { type OptionListDraft, useOptionListDraft } from "../option-lists/use-option-list-draft";
import { showMessageToast } from "../undo/undo";

export function editListAction(definition: OptionListDefinition): Action {
  return definition.ownSection
    ? { label: copy.lists.board.editList(definition.title), icon: SlidersHorizontalIcon, to: fieldsSectionPath(definition.slug) }
    : { label: copy.optionLists.picker.editList, icon: SlidersHorizontalIcon, to: listPagePath(definition.slug) };
}

type Column = KanbanColumn<EntityRecord>;

export type MenuKanbanProps = KanbanProps<EntityRecord> & {
  list: OptionListDefinition | undefined;
  onHide: (key: string) => void;
};

interface FocusWish {
  key: string;
  gone?: number;
}

const menuButton = (key: string) => document.querySelector<HTMLElement>(`[data-slot=kanban] [data-column-menu="${CSS.escape(key)}"]`);

function useColumnFocus(shown: readonly string[]) {
  const [wish, setWish] = useState<FocusWish | null>(null);
  const joined = shown.join("\n");
  useLayoutEffect(() => {
    if (!wish) return;
    const keys = joined ? joined.split("\n") : [];
    if (wish.gone !== undefined && keys.includes(wish.key)) return;
    setWish(null);
    const target = wish.gone === undefined ? wish.key : keys[Math.min(wish.gone, keys.length - 1)];
    const button = target === undefined ? null : menuButton(target);
    if (!button) return;
    button.focus({ preventScroll: true });
    button.closest("[data-slot=kanban-column]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [wish, joined]);
  return setWish;
}

const renameBox = () => document.querySelector<HTMLTextAreaElement>("[data-column-rename] textarea");

function focusRename() {
  const box = renameBox();
  box?.focus();
  box?.select();
}

const shownKeys = (columns: readonly Column[] | undefined) => (columns ?? []).filter((column) => !column.hidden).map((column) => groupKeyOf(column.key));

function ColumnMenu({ column, actions }: { column: Column; actions: readonly MenuEntry[] }) {
  return (
    <MoreMenu
      actions={actions}
      label={copy.lists.board.columnActions(column.label)}
      look="ghost"
      trigger={{ "data-column-menu": groupKeyOf(column.key), "data-edge": "end" }}
    />
  );
}

export function MenuKanban({ list, ...props }: MenuKanbanProps) {
  return list ? <OptionKanban list={list} {...props} /> : <HideKanban {...props} />;
}

function hideAction(key: string, shown: readonly string[], onHide: (key: string) => void, focus: (wish: FocusWish) => void): Action {
  return {
    label: copy.lists.board.hide,
    icon: EyeOffIcon,
    onClick: () => onHide(key),
    afterClose: () => focus({ key, gone: shown.indexOf(key) }),
  };
}

function HideKanban({ columns, onHide, ...props }: Omit<MenuKanbanProps, "list">) {
  const shown = shownKeys(columns.data);
  const focus = useColumnFocus(shown);
  const data = columns.data?.map((column) => ({ ...column, menu: <ColumnMenu column={column} actions={[hideAction(groupKeyOf(column.key), shown, onHide, focus)]} /> }));
  return <Kanban columns={{ ...columns, data }} {...props} />;
}

function OptionKanban({ list, columns, onHide, ...props }: Omit<MenuKanbanProps, "list"> & { list: OptionListDefinition }) {
  const draft = useOptionListDraft(list, { onError: showMessageToast, refetchOnMount: false });
  const [renaming, setRenaming] = useState<string | null>(null);
  const { rows } = draft;
  const ordered = useMemo(() => {
    if (!columns.data || rows.length === 0) return columns.data;
    const rank = new Map(rows.map((row, index) => [row.id, index]));
    const rankOf = (column: Column) => (column.key === null ? rows.length : (rank.get(column.key) ?? -1));
    return columns.data
      .filter((column) => rankOf(column) >= 0)
      .toSorted((a, b) => rankOf(a) - rankOf(b))
      .map((column) => {
        const row = column.key === null ? undefined : rows[rankOf(column)];
        return row && row.name !== column.label ? { ...column, label: row.name } : column;
      });
  }, [columns.data, rows]);
  const shown = shownKeys(ordered);
  const focus = useColumnFocus(shown);
  const options = new Set(rows.map((row) => row.id));
  const neighbor = (key: string, step: 1 | -1) => {
    const at = shown.indexOf(key);
    const side = step < 0 ? shown.slice(0, Math.max(at, 0)).reverse() : shown.slice(at + 1);
    return side.find((one) => options.has(one));
  };
  const move = (key: string, over: string | undefined) => {
    if (over !== undefined) draft.moveTo(key, over).catch((failure: unknown) => showMessageToast(errorMessage(failure)));
  };
  const keepFocus = (key: string) => () => focus({ key });
  const moveColumn = (key: string | null, over: string | null) => {
    if (key !== null && over !== null) move(key, over);
  };
  const actionsOf = (column: Column): MenuEntry[] => {
    const key = groupKeyOf(column.key);
    const hide = hideAction(key, shown, onHide, focus);
    const row = column.key === null ? undefined : rows.find((one) => one.id === column.key && !one.adding);
    if (!row) return [hide];
    const left = neighbor(key, -1);
    const right = neighbor(key, 1);
    const choices = Object.entries(list.extras).flatMap(([extraKey, extra]): MenuEntry[] =>
      extra.kind === "select"
        ? [
            {
              label: extra.label,
              choices: (extra as SelectSetting).options,
              value: String(row.extras[extraKey] ?? (extra as SelectSetting).default),
              separated: true,
              onChoose: (value) => draft.edit(row.id, { extras: { ...row.extras, [extraKey]: value } }),
            },
          ]
        : [],
    );
    return [
      { label: copy.lists.board.rename, icon: PencilIcon, onClick: () => setRenaming(row.id), afterClose: focusRename },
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
        onClick: () => void draft.remove(row),
        afterClose: () => focus({ key, gone: shown.indexOf(key) }),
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
              if (active === null || active === document.body || active.closest("[data-column-rename]")) focus({ key: column.key as string });
            }}
          />
        ),
      }),
  }));
  return (
    <>
      <Kanban columns={{ ...columns, data }} onMoveColumn={moveColumn} {...props} />
      <DraftDeleteDialog draft={draft} onCancel={() => draft.deleting && focus({ key: draft.deleting.option.id })} />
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
    <div data-column-rename="" className="min-w-0 flex-1 py-kanban-rename-y" onKeyDown={onKeyDown} onBlur={onBlur}>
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
          <div className="flex items-center gap-group-gap">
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
