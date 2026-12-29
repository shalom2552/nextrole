import {
  applyListState,
  copy,
  doneFieldsOf,
  doneNoun,
  type EntityRecord,
  type EntityType,
  type EntityValues,
  entityTypeOf,
  type FieldDefinition,
  type FieldOfKind,
  fixedValuesOf,
  idsOf,
  isRequiredField,
  isStoredField,
  type ListContext,
  type ListField,
  type ListState,
  linkRuleErrors,
  linkableTypeOf,
  linkableTypes,
  type OptionListDefinition,
  type OptionListRef,
  paletteList,
  readRecordLinks,
  readReminder,
  type RecordHit,
  type RelatedRecord,
  type ReminderState,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { type KeyboardEvent, type ReactNode, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { matchesChord } from "@/lib/chord";
import { ownChords } from "../commands/keys";
import { ChoiceMenu } from "../components/ChoiceField";
import type { ActiveTableCell, CellCloseFocus, CellEditMode, DataTableCellEdit } from "../components/DataTable";
import { type HeldDraft, type InlineDraft, InlineField, type InlineFieldControl } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { NumberBox, parseNumber } from "../components/NumberBox";
import { inputName, nativeInput } from "../components/native-input";
import { PickerSurface } from "../components/picker/PickerSurface";
import { RelationMenu } from "../components/RelationPicker";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { type EntityEdit, useUpdateEntity } from "../entities/api";
import { checkEntityField, EntityInlineField } from "../entities/EntityInlineField";
import { asText, fromText, numberOf } from "../entities/fields/controls";
import { sameFieldValue, webKindPart } from "../entities/fields/kinds";
import { RecordChip } from "../entities/fields/record-chip";
import { useCreateRelated } from "../entities/fields/relation";
import { useMarkDone } from "../entities/use-mark-done";
import { useRelatedRecord } from "../entities/use-record-identity";
import { FixedValueMark, fixedListMarks } from "../fixed-lists/marks";
import { listEditView } from "../option-lists/ListEditView";
import { OptionPickerMenu } from "../option-lists/OptionPicker";
import { showErrorToast } from "../undo/undo";

type InlineFieldKind = "text" | "number" | "url" | "email" | "phone";

const inlineKinds = new Set<FieldDefinition["kind"]>(["text", "number", "url", "email", "phone"]);

export function fieldEditMode(type: EntityType, field: FieldDefinition, values: EntityValues): CellEditMode | false {
  if (!isStoredField(field) || field.key === type.titleField) return false;
  if (field.kind === "longText" || field.kind === "richText") return false;
  if (field.kind === "singleOption" && field.list === paletteList.slug) return false;
  if (type.recordPage.appliesWhen?.[field.key]?.(values) === false) return false;
  if (field.kind === "checkbox") return "toggle";
  if (inlineKinds.has(field.kind)) return "inline";
  return "popover";
}

interface PendingEdit {
  id: string;
  values: EntityValues;
  related: Record<string, RelatedRecord> | undefined;
}

const nothingPending: readonly PendingEdit[] = [];

const refusedBox = ":is([data-slot=table-cell-input], [data-slot=table-cell-form]) [aria-invalid=true]";

interface UseTableCellEditOptions {
  type: ResolvedEntityType | undefined;
  builtIn: EntityType;
  fields: readonly ListField[] | undefined;
  state: ListState;
  context: ListContext | undefined;
  today: string;
  name: (record: EntityRecord) => string;
  definitionOf: (ref: OptionListRef) => OptionListDefinition;
  records: readonly EntityRecord[] | undefined;
  enabled: boolean;
}

type SaveCell = (record: EntityRecord, field: FieldDefinition, value: unknown, related?: Record<string, RelatedRecord>) => Promise<string | null>;

type CommitImmediate = (record: EntityRecord, field: FieldDefinition, value: unknown, related?: Record<string, RelatedRecord>) => void;

type ToRelated = ReturnType<typeof useRelatedRecord>;

export function useTableCellEdit({ type, builtIn, fields, state, context, today, name, definitionOf, records, enabled }: UseTableCellEditOptions) {
  const { mutateAsync: update } = useUpdateEntity(builtIn);
  const markDone = useMarkDone(builtIn);
  const toRelated = useRelatedRecord();
  const [pending, setPending] = useState(nothingPending);
  const [editingList, setEditingList] = useState<OptionListDefinition | null>(null);
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const queues = useRef(new Map<string, Promise<unknown>>());

  const fieldByKey = useMemo(() => new Map((type?.fields ?? []).map((field) => [field.key, field])), [type]);

  const saidFor = useCallback(
    (record: EntityRecord, field: FieldDefinition, value: unknown, related?: Record<string, RelatedRecord>): EntityEdit => {
      const done = doneFieldsOf(builtIn);
      if (done?.state === field.key && value !== ("done" satisfies ReminderState)) return { kind: "reopened", thing: doneNoun(builtIn) };
      if (fields && context) {
        const nextRecord: EntityRecord = {
          ...record,
          values: { ...record.values, [field.key]: value },
          ...(related && { related: { ...record.related, ...related } }),
        };
        const before = applyListState([record], state, fields, context, today);
        const after = applyListState([nextRecord], state, fields, context, today);
        if (before.records.length > 0 && after.records.length === 0) return { kind: "changed", thing: builtIn.labels };
        if (state.group !== null) {
          const groupKeys = (groups: typeof before.groups) =>
            groups
              .filter((group) => group.rows.length > 0)
              .map((group) => group.key)
              .join("\n");
          if (groupKeys(before.groups) !== groupKeys(after.groups)) return { kind: "moved", thing: builtIn.labels };
        }
      }
      const loses = webKindPart(field).loses?.(record.values[field.key], value) === true;
      return loses ? { kind: "changed", thing: builtIn.labels } : { kind: "edited" };
    },
    [builtIn, fields, context, state, today],
  );

  const send = useCallback(
    async (record: EntityRecord, field: FieldDefinition, value: unknown, related?: Record<string, RelatedRecord>) => {
      const done = doneFieldsOf(builtIn);
      if (done?.state === field.key && value === ("done" satisfies ReminderState)) {
        await markDone({ id: record.id, reminder: readReminder(record.values[done.due]) });
        return;
      }
      await update({ id: record.id, values: { [field.key]: value }, said: saidFor(record, field, value, related) });
    },
    [builtIn, markDone, update, saidFor],
  );

  const saveCell = useCallback<SaveCell>(
    async (record, field, value, related) => {
      if (!type) return null;
      const refusal = checkEntityField(type, field, value);
      if (refusal) return refusal;
      const { id } = record;
      const edit: PendingEdit = { id, values: { [field.key]: value }, related };
      setPending((before) => [...before, edit]);
      const sent = (queues.current.get(id) ?? Promise.resolve()).then(() => send(record, field, value, related));
      const settled = sent.catch(() => {});
      queues.current.set(id, settled);
      try {
        await sent;
        return null;
      } finally {
        if (queues.current.get(id) === settled) queues.current.delete(id);
        setPending((before) => before.filter((one) => one !== edit));
      }
    },
    [type, send],
  );

  const commitImmediate = useCallback<CommitImmediate>(
    (record, field, value, related) => {
      if (sameFieldValue(field, record.values[field.key], value)) return;
      const failed = (error: unknown) => showErrorToast(error, copy.lists.tableEdit.saveError(field.label, name(record)));
      void saveCell(record, field, value, related).then((refusal) => refusal && failed(new Error(refusal)), failed);
    },
    [saveCell, name],
  );

  const shownRecords = useMemo(() => {
    if (!records || pending.length === 0) return records;
    return records.map((record) => {
      const edits = pending.filter((edit) => edit.id === record.id);
      if (edits.length === 0) return record;
      const related = edits.flatMap((edit) => (edit.related ? [edit.related] : []));
      return {
        ...record,
        values: Object.assign({}, record.values, ...edits.map((edit) => edit.values)),
        ...(related.length > 0 && { related: Object.assign({}, record.related, ...related) }),
      };
    });
  }, [records, pending]);

  const savedRecords = useRef(records);
  savedRecords.current = records;
  const drafts = useRef(new Map<string, InlineDraft<unknown>>());

  const editorOf = useCallback(
    ({ row, rowId, columnId }: ActiveTableCell<EntityRecord>) => {
      const key = `${rowId}:${columnId}`;
      const held: HeldDraft<unknown> = {
        draft: drafts.current.get(key),
        hold: (draft) => {
          if (draft) drafts.current.set(key, draft);
          else drafts.current.delete(key);
        },
      };
      const saved = savedRecords.current?.find((record) => record.id === rowId) ?? row;
      return { key, held, name: name(row), value: saved.values[columnId] };
    },
    [name],
  );

  const cellEdit = useMemo<DataTableCellEdit<EntityRecord> | undefined>(() => {
    if (!enabled || !type) return undefined;
    return {
      mode: (record, columnId) => {
        const field = fieldByKey.get(columnId);
        return field ? fieldEditMode(type, field, record.values) : false;
      },
      label: (record, columnId) => {
        const field = fieldByKey.get(columnId);
        if (!field) return "";
        const recordName = name(record);
        return field.kind === "checkbox" ? copy.lists.tableEdit.toggleCell(field.label, recordName) : copy.lists.tableEdit.editCell(field.label, recordName);
      },
      checked: (record, columnId) => record.values[columnId] === true,
      canSwitch: () => document.querySelector(refusedBox) === null,
      onActive: setEditingRow,
      onToggle: (record, columnId) => {
        const field = fieldByKey.get(columnId);
        if (field) commitImmediate(record, field, !(record.values[field.key] === true));
      },
      renderInline: (cell, onDone) => {
        const field = fieldByKey.get(cell.columnId);
        if (!field) return null;
        const { key, ...editor } = editorOf(cell);
        return <InlineCellEditor key={key} type={type} cell={cell} field={field as FieldOfKind<InlineFieldKind>} {...editor} onSave={saveCell} onDone={onDone} />;
      },
      renderPopover: (cell, onDone) => {
        const field = fieldByKey.get(cell.columnId);
        if (!field) return null;
        const { key, ...editor } = editorOf(cell);
        return (
          <PopoverCellEditor
            key={key}
            type={type}
            cell={cell}
            field={field}
            definitionOf={definitionOf}
            toRelated={toRelated}
            {...editor}
            onSave={saveCell}
            onCommit={commitImmediate}
            onEditList={setEditingList}
            onDone={onDone}
          />
        );
      },
    };
  }, [enabled, type, fieldByKey, name, definitionOf, toRelated, commitImmediate, saveCell, editorOf]);

  const editView = editingList ? listEditView(editingList) : null;
  const dialog = editView ? (
    <ResponsiveDialog open onOpenChange={(open) => !open && setEditingList(null)} title={editView.title} description={editView.description} heading={editView.heading} titleIcon={editView.titleIcon}>
      {editView.content}
    </ResponsiveDialog>
  ) : null;

  return { records: shownRecords, cellEdit, editingRow, dialog };
}

interface CellEditorProps {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  name: string;
  value: unknown;
  held: HeldDraft<unknown>;
  onSave: SaveCell;
  onDone: (focus: CellCloseFocus) => void;
}

function useCellSave(record: EntityRecord, name: string, field: FieldDefinition, onSave: SaveCell) {
  const open = useRef(true);
  useLayoutEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return async (value: unknown) => {
    const failed = (error: unknown) => {
      if (!open.current) showErrorToast(error, copy.lists.tableEdit.saveError(field.label, name));
    };
    try {
      const refusal = await onSave(record, field, value);
      if (refusal) failed(new Error(refusal));
      return refusal;
    } catch (error) {
      failed(error);
      throw error;
    }
  };
}

function InlineCellEditor({ type, cell, name, field, value, held, onSave, onDone }: CellEditorProps & { field: FieldOfKind<InlineFieldKind> }) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const control = useRef<InlineFieldControl<unknown> | null>(null);
  const save = useCellSave(cell.row, name, field, onSave);

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(input.current.value.length, input.current.value.length);
    return () => {
      if (!control.current?.invalid) void control.current?.commit();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isComposing(event) || !matchesChord(event.nativeEvent, ownChords.cancelEdit)) return;
    event.preventDefault();
    event.stopPropagation();
    onDone("refocus");
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape bubbling up from the box inside.
    <div ref={box} data-slot="table-cell-input" className="relative flex items-center" onKeyDown={onKeyDown}>
      <InlineField
        boxed
        className="flex-1"
        value={value}
        equals={(a, b) => sameFieldValue(field, a, b)}
        check={(next) => checkEntityField(type, field, next)}
        held={held}
        onSave={save}
        onEnter={() => onDone("refocus")}
        onLeave={onDone}
        showError={(error) => (
          <Popover open>
            <PopoverAnchor virtualRef={box} />
            <PopoverContent
              side="bottom"
              align="start"
              onOpenAutoFocus={(event) => event.preventDefault()}
              onInteractOutside={(event) => event.preventDefault()}
              className="w-auto max-w-table-popover rounded-menu px-dialog-x py-rows"
            >
              {error}
            </PopoverContent>
          </Popover>
        )}
      >
        {(given) => {
          control.current = given;
          const shared = {
            ref: input,
            id: given.id,
            name: inputName(type.slug, field.key),
            "aria-label": field.label,
            "aria-invalid": given.invalid || undefined,
            "aria-describedby": given.describedBy,
          };
          return field.kind === "number" ? (
            <NumberBox
              {...shared}
              {...(field.whole ? nativeInput.integer : nativeInput.decimal)}
              value={numberOf(given.value)}
              parse={parseNumber}
              className="text-end tabular-nums"
              onChange={given.onChange}
            />
          ) : (
            <LineInput {...shared} {...nativeInput[field.kind]} value={asText(given.value)} onChange={(event) => given.onChange(fromText(event.target.value))} />
          );
        }}
      </InlineField>
    </div>
  );
}

interface PopoverCellEditorProps extends CellEditorProps {
  field: FieldDefinition;
  definitionOf: (ref: OptionListRef) => OptionListDefinition;
  toRelated: ToRelated;
  onCommit: CommitImmediate;
  onEditList: (definition: OptionListDefinition) => void;
}

function PopoverCellEditor({ type, cell, name, field, value, held, definitionOf, toRelated, onSave, onCommit, onEditList, onDone }: PopoverCellEditorProps) {
  if (field.kind === "singleOption" || field.kind === "multiOption") {
    return <OptionCellPopover type={type} cell={cell} field={field} definitionOf={definitionOf} onCommit={onCommit} onEditList={onEditList} onDone={onDone} />;
  }
  if (field.kind === "fixedOption") {
    return <FixedCellPopover cell={cell} field={field} onCommit={onCommit} onDone={onDone} />;
  }
  if (field.kind === "relation") {
    return <RelationCellPopover type={type} cell={cell} field={field} toRelated={toRelated} onCommit={onCommit} onDone={onDone} />;
  }
  if (field.kind === "recordLinks") {
    return <RecordLinksCellPopover cell={cell} field={field} toRelated={toRelated} onCommit={onCommit} onDone={onDone} />;
  }
  return <FormCellPopover type={type} cell={cell} name={name} field={field} value={value} held={held} onSave={onSave} onDone={onDone} />;
}

const skipFocus = () => true;

interface CellPopoverProps {
  anchor: HTMLElement;
  title: string;
  slot: string;
  form?: boolean;
  className?: string;
  onDone: (focus: CellCloseFocus) => void;
  onBeforeClose?: (escaped: boolean) => boolean;
  children: (closeWith: (focus: CellCloseFocus) => void) => ReactNode;
}

function CellPopover({ anchor, title, slot, form, className, onDone, onBeforeClose, children }: CellPopoverProps) {
  const closeFocus = useRef<CellCloseFocus>("none");
  const escaped = useRef(false);
  const anchorRef = useRef<HTMLElement | null>(anchor);
  anchorRef.current = anchor;

  function closeWith(focus: CellCloseFocus) {
    closeFocus.current = focus;
    onDone(focus);
  }

  function handleOpenChange(open: boolean) {
    if (open) return;
    const wasEscaped = escaped.current;
    escaped.current = false;
    if (onBeforeClose && !onBeforeClose(wasEscaped)) return;
    onDone(wasEscaped ? "refocus" : closeFocus.current);
  }

  return (
    <PickerSurface
      open
      onOpenChange={handleOpenChange}
      onEscape={() => {
        escaped.current = true;
        closeFocus.current = "refocus";
      }}
      onTabOut={(back) => {
        closeFocus.current = back ? "prev" : "next";
      }}
      afterClose={skipFocus}
      keepOpenOn={anchorRef}
      anchor={anchor}
      title={title}
      slot={slot}
      form={form}
      className={className}
    >
      {() => children(closeWith)}
    </PickerSurface>
  );
}

interface LinkChipEntry {
  id: string;
  type: EntityType;
  name: string;
  icon?: boolean;
  onRemove?: (() => void) | undefined;
}

function LinkChips({ items }: { items: readonly LinkChipEntry[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-inline border-b px-picker-item-x py-rows">
      {items.map((item) => (
        <RecordChip key={item.id} type={item.type} id={item.id} name={item.name} icon={item.icon} onRemove={item.onRemove} />
      ))}
    </div>
  );
}

function OptionCellPopover({
  type,
  cell,
  field,
  definitionOf,
  onCommit,
  onEditList,
  onDone,
}: {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  field: FieldOfKind<"singleOption" | "multiOption">;
  definitionOf: (ref: OptionListRef) => OptionListDefinition;
  onCommit: CommitImmediate;
  onEditList: (definition: OptionListDefinition) => void;
  onDone: (focus: CellCloseFocus) => void;
}) {
  const definition = definitionOf(field.list);
  const value = cell.row.values[field.key];

  return (
    <CellPopover anchor={cell.anchor} title={field.label} slot="option-picker" onDone={onDone}>
      {(closeWith) =>
        field.kind === "multiOption" ? (
          <OptionPickerMenu
            definition={definition}
            label={field.label}
            multiple
            refetchOnMount={false}
            value={Array.isArray(value) ? value : []}
            touch={false}
            onEdit={() => {
              closeWith("none");
              onEditList(definition);
            }}
            onChange={(next) => onCommit(cell.row, field, next)}
          />
        ) : (
          <OptionPickerMenu
            definition={definition}
            label={field.label}
            required={isRequiredField(type, field)}
            refetchOnMount={false}
            value={typeof value === "string" ? value : null}
            touch={false}
            close={() => closeWith("refocus")}
            onEdit={() => {
              closeWith("none");
              onEditList(definition);
            }}
            onChange={(next) => onCommit(cell.row, field, next)}
          />
        )
      }
    </CellPopover>
  );
}

function FixedCellPopover({
  cell,
  field,
  onCommit,
  onDone,
}: {
  cell: ActiveTableCell<EntityRecord>;
  field: FieldOfKind<"fixedOption">;
  onCommit: CommitImmediate;
  onDone: (focus: CellCloseFocus) => void;
}) {
  const value = typeof cell.row.values[field.key] === "string" ? (cell.row.values[field.key] as string) : null;
  const marks = fixedListMarks[field.fixedList];
  const choices = fixedValuesOf(field).map((entry) => ({
    value: entry.value,
    label: entry.label,
    ...(marks?.tones[entry.value] && { lead: <FixedValueMark label="" tone={marks.tones[entry.value] as NonNullable<(typeof marks.tones)[string]>} /> }),
  }));

  return (
    <CellPopover anchor={cell.anchor} title={field.label} slot="option-picker" onDone={onDone}>
      {(closeWith) => (
        <ChoiceMenu
          label={field.label}
          value={value}
          choices={choices}
          touch={false}
          close={(then) => {
            closeWith("refocus");
            then?.();
          }}
          onPick={(next) => {
            if (next !== null) onCommit(cell.row, field, next);
          }}
        />
      )}
    </CellPopover>
  );
}

function RelationCellPopover({
  type,
  cell,
  field,
  toRelated,
  onCommit,
  onDone,
}: {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  field: FieldOfKind<"relation">;
  toRelated: ToRelated;
  onCommit: CommitImmediate;
  onDone: (focus: CellCloseFocus) => void;
}) {
  const target = entityTypeOf(field.target) as EntityType;
  const ids = idsOf(cell.row.values[field.key]);
  const known = cell.row.related ?? {};
  const required = isRequiredField(type, field);
  const holdsLastLink = linkRuleErrors(type, { ...cell.row.values, [field.key]: [] }, { [field.key]: [] })[field.key] !== undefined;

  function take(related: RelatedRecord) {
    const next = field.several ? [...ids, related.id] : related.id;
    onCommit(cell.row, field, next, { [related.id]: related });
  }

  function pick(hit: RecordHit) {
    if (!field.several && hit.record.id === ids[0]) return;
    take(toRelated(target, hit.record));
  }

  const onCreate = useCreateRelated(target, toRelated, take);
  const removable = !((required || holdsLastLink) && ids.length === 1);
  const chips: LinkChipEntry[] = field.several
    ? ids.map((id) => ({
        id,
        type: target,
        name: known[id]?.oneLine ?? "",
        onRemove: removable
          ? () =>
              onCommit(
                cell.row,
                field,
                ids.filter((other) => other !== id),
              )
          : undefined,
      }))
    : [];

  return (
    <CellPopover anchor={cell.anchor} title={field.label} slot="relation-picker" className="w-relation-picker" onDone={onDone}>
      {(closeWith) => (
        <>
          <LinkChips items={chips} />
          <RelationMenu
            types={[target]}
            label={field.label}
            current={field.several ? undefined : ids[0]}
            exclude={field.several ? [...ids, cell.row.id] : [cell.row.id]}
            touch={false}
            closeOnPick={!field.several}
            onPick={pick}
            onCreate={onCreate}
            onClear={!field.several && !required ? () => onCommit(cell.row, field, null) : undefined}
            close={() => closeWith("refocus")}
          />
        </>
      )}
    </CellPopover>
  );
}

function RecordLinksCellPopover({
  cell,
  field,
  toRelated,
  onCommit,
  onDone,
}: {
  cell: ActiveTableCell<EntityRecord>;
  field: FieldDefinition;
  toRelated: ToRelated;
  onCommit: CommitImmediate;
  onDone: (focus: CellCloseFocus) => void;
}) {
  const known = cell.row.related ?? {};
  const links = readRecordLinks(cell.row.values[field.key]).flatMap((link) => {
    const linkType = linkableTypeOf(link.type);
    return linkType ? [{ type: linkType, id: link.id }] : [];
  });
  const refs = links.map((link) => ({ type: link.type.slug, id: link.id }));

  function pick(hit: RecordHit) {
    const linkType = linkableTypeOf(hit.type) as EntityType;
    const related = toRelated(linkType, hit.record);
    onCommit(cell.row, field, [...refs, { type: linkType.slug, id: related.id }], { [related.id]: related });
  }

  const chips: LinkChipEntry[] = links.map((link) => ({
    id: link.id,
    type: link.type,
    name: known[link.id]?.oneLine ?? "",
    icon: true,
    onRemove: () =>
      onCommit(
        cell.row,
        field,
        refs.filter((other) => other.id !== link.id),
      ),
  }));

  return (
    <CellPopover anchor={cell.anchor} title={field.label} slot="relation-picker" className="w-relation-picker" onDone={onDone}>
      {(closeWith) => (
        <>
          <LinkChips items={chips} />
          <RelationMenu
            types={linkableTypes}
            label={field.label}
            exclude={[...refs.map((link) => link.id), cell.row.id]}
            touch={false}
            closeOnPick={false}
            onPick={pick}
            close={() => closeWith("refocus")}
          />
        </>
      )}
    </CellPopover>
  );
}

function FormCellPopover({ type, cell, name, field, value, held, onSave, onDone }: CellEditorProps & { field: FieldDefinition }) {
  const form = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const controlId = useId();
  const save = useCellSave(cell.row, name, field, onSave);

  function onBeforeClose(escaped: boolean) {
    cancelled.current = escaped;
    if (escaped) return true;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && form.current?.contains(focused) && focused.closest("[data-editing]")) flushSync(() => focused.blur());
    return !form.current?.querySelector("[aria-invalid='true']");
  }

  return (
    <CellPopover
      anchor={cell.anchor}
      title={field.label}
      slot="table-cell-form"
      form
      className={field.kind === "reminder" ? "w-picker-menu-max" : "w-table-popover"}
      onDone={onDone}
      onBeforeClose={onBeforeClose}
    >
      {(closeWith) => (
        <div ref={form} data-field-look="" className="flex min-w-0 flex-col gap-label">
          {field.kind !== "reminder" && (
            <label htmlFor={controlId} className="text-field-label text-faint">
              {field.label}
            </label>
          )}
          <EntityInlineField
            type={type}
            id={controlId}
            recordId={cell.row.id}
            field={field}
            value={value}
            values={cell.row.values}
            required={isRequiredField(type, field)}
            held={{ draft: held.draft, hold: (draft) => held.hold(cancelled.current ? null : draft) }}
            onSave={(_, next) => save(next)}
            onEnter={() => closeWith("refocus")}
          />
        </div>
      )}
    </CellPopover>
  );
}
