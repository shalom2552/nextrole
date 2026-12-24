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
import { type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { matchesChord } from "@/lib/chord";
import { errorMessage } from "../api/client";
import { ownChords } from "../commands/keys";
import { ChoiceMenu } from "../components/ChoiceField";
import type { ActiveTableCell, CellCloseFocus, CellEditMode, DataTableCellEdit } from "../components/DataTable";
import { ErrorText } from "../components/ErrorText";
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
  values: EntityValues;
  related?: Record<string, RelatedRecord>;
  token: number;
}

const nothingPending: ReadonlyMap<string, PendingEdit> = new Map();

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
  const tokens = useRef(0);
  const queues = useRef(new Map<string, Promise<unknown>>());
  const blocked = useRef(false);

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
        const after = applyListState([nextRecord], state, fields, context, today);
        if (after.records.length === 0) return { kind: "changed", thing: builtIn.labels };
        if (state.group !== null) {
          const before = applyListState([record], state, fields, context, today);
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

  const saveCell = useCallback<SaveCell>(
    async (record, field, value, related) => {
      if (!type) return null;
      const refusal = checkEntityField(type, field, value);
      if (refusal) return refusal;
      if (sameFieldValue(field, record.values[field.key], value)) return null;
      const done = doneFieldsOf(builtIn);
      if (done?.state === field.key && value === ("done" satisfies ReminderState)) {
        await markDone({ id: record.id, reminder: readReminder(record.values[done.due]) });
        return null;
      }
      await update({ id: record.id, values: { [field.key]: value }, said: saidFor(record, field, value, related) });
      return null;
    },
    [type, builtIn, markDone, update, saidFor],
  );

  const commitImmediate = useCallback<CommitImmediate>(
    (record, field, value, related) => {
      if (!type) return;
      if (sameFieldValue(field, record.values[field.key], value)) return;
      const token = ++tokens.current;
      const { id } = record;
      setPending((before) => {
        const previous = before.get(id);
        return new Map(before).set(id, {
          values: { ...previous?.values, [field.key]: value },
          related: related ? { ...previous?.related, ...related } : previous?.related,
          token,
        });
      });
      const send = () =>
        saveCell(record, field, value, related).then(
          (refusal) => {
            if (refusal) showErrorToast(new Error(refusal), copy.lists.tableEdit.saveError(field.label));
          },
          (error: unknown) => {
            showErrorToast(error, copy.lists.tableEdit.saveError(field.label));
          },
        );
      const sent = (queues.current.get(id) ?? Promise.resolve()).then(send);
      queues.current.set(id, sent);
      void sent.finally(() => {
        if (queues.current.get(id) === sent) queues.current.delete(id);
        setPending((before) => {
          if (before.get(id)?.token !== token) return before;
          const after = new Map(before);
          after.delete(id);
          return after;
        });
      });
    },
    [type, saveCell],
  );

  const shownRecords = useMemo(() => {
    if (!records || pending.size === 0) return records;
    return records.map((record) => {
      const edit = pending.get(record.id);
      if (!edit) return record;
      return {
        ...record,
        values: { ...record.values, ...edit.values },
        ...(edit.related && { related: { ...record.related, ...edit.related } }),
      };
    });
  }, [records, pending]);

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
      canSwitch: () => !blocked.current,
      onToggle: (record, columnId) => {
        const field = fieldByKey.get(columnId);
        if (field) commitImmediate(record, field, !(record.values[field.key] === true));
      },
      renderInline: (cell, onDone) => {
        const field = fieldByKey.get(cell.columnId);
        return field ? (
          <InlineCellEditor key={`${cell.rowId}:${cell.columnId}`} type={type} cell={cell} field={field as FieldOfKind<InlineFieldKind>} blocked={blocked} onSave={saveCell} onDone={onDone} />
        ) : null;
      },
      renderPopover: (cell, onDone) => {
        const field = fieldByKey.get(cell.columnId);
        return field ? (
          <PopoverCellEditor
            key={`${cell.rowId}:${cell.columnId}`}
            type={type}
            cell={cell}
            field={field}
            definitionOf={definitionOf}
            toRelated={toRelated}
            blocked={blocked}
            onSave={saveCell}
            onCommit={commitImmediate}
            onEditList={setEditingList}
            onDone={onDone}
          />
        ) : null;
      },
    };
  }, [enabled, type, fieldByKey, name, definitionOf, toRelated, commitImmediate, saveCell]);

  const editView = editingList ? listEditView(editingList) : null;
  const dialog = editView ? (
    <ResponsiveDialog open onOpenChange={(open) => !open && setEditingList(null)} title={editView.title} description={editView.description} heading={editView.heading} titleIcon={editView.titleIcon}>
      {editView.content}
    </ResponsiveDialog>
  ) : null;

  return { records: shownRecords, cellEdit, dialog };
}

interface InlineCellEditorProps {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  field: FieldOfKind<InlineFieldKind>;
  blocked: RefObject<boolean>;
  onSave: SaveCell;
  onDone: (focus: CellCloseFocus) => void;
}

function InlineCellEditor({ type, cell, field, blocked, onSave, onDone }: InlineCellEditorProps) {
  const { row: record } = cell;
  const initial = record.values[field.key];
  const [draft, setDraft] = useState<unknown>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closed = useRef(false);
  const mounted = useRef(true);
  const errorId = useId();
  const fieldName = inputName(type.slug, field.key);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      blocked.current = false;
    };
  }, [blocked]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, []);

  async function commit(focus: CellCloseFocus) {
    if (closed.current || saving) return;
    const refusal = checkEntityField(type, field, draft);
    if (refusal) {
      blocked.current = true;
      setError(refusal);
      return;
    }
    blocked.current = false;
    if (sameFieldValue(field, initial, draft)) {
      closed.current = true;
      onDone(focus);
      return;
    }
    setSaving(true);
    try {
      const failure = await onSave(record, field, draft);
      if (failure) {
        if (mounted.current) {
          blocked.current = true;
          setError(failure);
          setSaving(false);
        } else {
          showErrorToast(new Error(failure), copy.lists.tableEdit.saveError(field.label));
        }
        return;
      }
      closed.current = true;
      onDone(focus);
    } catch (thrown) {
      if (mounted.current) {
        blocked.current = true;
        setError(errorMessage(thrown));
        setSaving(false);
      } else {
        showErrorToast(thrown, copy.lists.tableEdit.saveError(field.label));
      }
    }
  }

  function onChange(next: unknown) {
    setDraft(next);
    if (error !== null) {
      const nextError = checkEntityField(type, field, next);
      blocked.current = nextError !== null;
      setError(nextError);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (isComposing(event)) return;
    if (matchesChord(event.nativeEvent, ownChords.cancelEdit)) {
      event.preventDefault();
      event.stopPropagation();
      blocked.current = false;
      closed.current = true;
      onDone("refocus");
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      void commit("refocus");
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      void commit(event.shiftKey ? "prev" : "next");
    }
  }

  function onBlur(event: FocusEvent<HTMLTextAreaElement>) {
    if (closed.current || saving) return;
    if (event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget)) return;
    void commit("none");
  }

  const shared = {
    ref: inputRef,
    name: fieldName,
    "aria-label": field.label,
    "aria-invalid": error !== null || undefined,
    "aria-describedby": error ? errorId : undefined,
    onKeyDown,
    onBlur,
  };

  const control =
    field.kind === "number" ? (
      <NumberBox {...shared} {...(field.whole ? nativeInput.integer : nativeInput.decimal)} value={numberOf(draft)} parse={parseNumber} className="text-end tabular-nums" onChange={onChange} />
    ) : (
      <LineInput {...shared} {...nativeInput[field.kind]} value={asText(draft)} onChange={(event) => onChange(fromText(event.target.value))} />
    );

  return (
    <div ref={wrapRef} data-slot="table-cell-input" className="relative flex h-table-row items-center">
      {control}
      {error && (
        <Popover open>
          <PopoverAnchor virtualRef={wrapRef} />
          <PopoverContent
            side="bottom"
            align="start"
            onOpenAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            className="w-auto max-w-table-popover rounded-menu px-dialog-x py-rows"
          >
            <ErrorText id={errorId}>{error}</ErrorText>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

interface PopoverCellEditorProps {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  field: FieldDefinition;
  definitionOf: (ref: OptionListRef) => OptionListDefinition;
  toRelated: ToRelated;
  blocked: RefObject<boolean>;
  onSave: SaveCell;
  onCommit: CommitImmediate;
  onEditList: (definition: OptionListDefinition) => void;
  onDone: (focus: CellCloseFocus) => void;
}

function PopoverCellEditor({ type, cell, field, definitionOf, toRelated, blocked, onSave, onCommit, onEditList, onDone }: PopoverCellEditorProps) {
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
  return <FormCellPopover type={type} cell={cell} field={field} blocked={blocked} onSave={onSave} onDone={onDone} />;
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

function FormCellPopover({
  type,
  cell,
  field,
  blocked,
  onSave,
  onDone,
}: {
  type: ResolvedEntityType;
  cell: ActiveTableCell<EntityRecord>;
  field: FieldDefinition;
  blocked: RefObject<boolean>;
  onSave: SaveCell;
  onDone: (focus: CellCloseFocus) => void;
}) {
  const formRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const controlId = useId();
  const value = cell.row.values[field.key];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      blocked.current = false;
    };
  }, [blocked]);

  async function saveValue(_: FieldDefinition, next: unknown) {
    try {
      const refusal = await onSave(cell.row, field, next);
      if (refusal && !mounted.current) showErrorToast(new Error(refusal), copy.lists.tableEdit.saveError(field.label));
      return refusal;
    } catch (error) {
      if (!mounted.current) {
        showErrorToast(error, copy.lists.tableEdit.saveError(field.label));
        return null;
      }
      throw error;
    }
  }

  function onBeforeClose(escaped: boolean) {
    if (escaped) {
      blocked.current = false;
      return true;
    }
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && formRef.current?.contains(focused) && focused.closest("[data-editing]")) {
      flushSync(() => focused.blur());
      if (formRef.current.querySelector("[aria-invalid='true']")) {
        blocked.current = true;
        return false;
      }
    }
    blocked.current = false;
    return true;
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
        <div ref={formRef} data-field-look="" className="flex min-w-0 flex-col gap-label">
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
            onSave={saveValue}
            onEnter={() => closeWith("refocus")}
          />
        </div>
      )}
    </CellPopover>
  );
}
