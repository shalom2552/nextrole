import {
  type BlockTimes,
  blockType,
  clockMinutes,
  copy,
  type EntityRecord,
  type FieldDefinition,
  minutesInDay,
  type RelatedRecord,
  type Reminder,
  readDate,
  wallClock,
  wallInstant,
} from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { type Ref, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { leaveBox } from "@/lib/focus-lost";
import { DateBox } from "../components/DateBox";
import { ErrorText } from "../components/ErrorText";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { RecordProperty } from "../components/RecordLayout";
import { type DialogDraft, type DialogHandle, DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { showErrorToast } from "../undo/undo";
import { EntityInlineField, type SaveField } from "../entities/EntityInlineField";
import { newLabel } from "../entities/paths";
import { usePicks } from "../entities/fields/controls";
import { RepeatFields } from "../entities/fields/RepeatFields";
import { useToday } from "../hooks/use-today";
import type { BlockValues } from "./block-draft";
import { type Span, spanOf, spanTimes } from "./layout";

export interface PanelBlock extends BlockValues {
  id: string | null;
  key: string;
  name: string;
  times: BlockTimes;
  rule?: Reminder | null;
  related?: EntityRecord["related"];
}

interface PanelEdits {
  fresh: number;
  dirty: boolean;
  onSave: () => void;
  onCancel: () => void;
}

export type PanelKey = "name" | keyof BlockValues;

interface BlockPanelProps {
  ref: Ref<DialogHandle>;
  block: PanelBlock | null;
  fieldsKey: string | undefined;
  draft: DialogDraft;
  edits: PanelEdits | null;
  timeZone: string;
  nameError: string | null;
  onName: (name: string) => void;
  onCommitName: () => void;
  onValue: (key: PanelKey, value: unknown) => Promise<string | null>;
  onTimes: (times: BlockTimes) => Promise<string | null>;
  onRule: (rule: Reminder) => Promise<string | null>;
  onDelete: () => void;
  onClose: () => void;
  afterClose: (id: string | null) => void;
}

const words = copy.records.blocks;
const fieldOf = (key: PanelKey) => blockType.fields.find((field) => field.key === key) as FieldDefinition;
const nameField = fieldOf("name");
const colorField = fieldOf("color");
const linksField = fieldOf("links");
const notesField = fieldOf("notes");

const sameSpan = (a: Span, b: Span) => a.day === b.day && a.top === b.top && a.bottom === b.bottom;
const endAfter = (top: number, end: number) => (end < top ? end + minutesInDay : end);
const daysLater = (bottom: number) => Math.max(0, Math.ceil(bottom / minutesInDay) - 1);

const timesOf = (span: Span, timeZone: string): BlockTimes =>
  span.bottom > span.top ? spanTimes(span, timeZone) : { start: wallInstant(span.day, span.top, timeZone), end: wallInstant(span.day, span.bottom, timeZone) };

function kindOf(block: PanelBlock): string {
  if (block.id === null) return copy.records.page.new(copy.terms.block);
  return block.rule && block.rule.repeat !== "never" ? copy.calendar.fromRoutine : copy.calendar.oneOffBlock;
}

export function BlockPanel({ ref, block, fieldsKey, draft: unsaved, edits, onClose, afterClose, onDelete, ...props }: BlockPanelProps) {
  const [held, setHeld] = useState({ block, fieldsKey });
  if (block && block !== held.block) setHeld({ block, fieldsKey });
  const shown = block ?? held.block;
  const draft = shown?.id === null;
  const shownId = shown?.id ? shown.key : null;
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const onRelated = useCallback((record: RelatedRecord) => setPicked((was) => ({ ...was, [record.id]: record })), []);

  const shownRule = useRef(props.onRule);
  useLayoutEffect(() => {
    if (block) shownRule.current = props.onRule;
  });
  const saveRule = useCallback((rule: Reminder, name: string) => {
    shownRule.current(rule).then(
      (refused) => refused && showErrorToast(new Error(refused), copy.records.blocks.repeatError(name)),
      (error: unknown) => showErrorToast(error, copy.records.blocks.repeatError(name)),
    );
  }, []);

  const title = draft ? copy.records.page.new(copy.terms.block) : shown?.name || copy.terms.block.title.one;
  return (
    <ResponsiveDialog
      ref={ref}
      draft={unsaved}
      side
      routed
      open={block !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      label={shown ? kindOf(shown) : undefined}
      autoFocus={draft}
      focusFirstOnPhone={draft}
      afterClose={() => afterClose(shownId)}
      headEnd={!draft && <IconButton label={copy.records.delete.action(copy.terms.block)} icon={Trash2Icon} size="icon" onClick={onDelete} />}
    >
      {shown && (
        <DialogViewBody footer={edits?.dirty && <DraftBar edits={edits} />}>
          <PanelFields
            key={`${block ? fieldsKey : held.fieldsKey}:${edits?.fresh ?? 0}`}
            block={{ ...shown, related: { ...shown.related, ...picked } }}
            instant={edits !== null}
            {...props}
            onRule={saveRule}
            onRelated={onRelated}
          />
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}

function DraftBar({ edits }: { edits: PanelEdits }) {
  return (
    <>
      <Button variant="outline" data-draft="" onClick={edits.onCancel}>
        {copy.common.cancel}
      </Button>
      <Button data-draft="" onClick={edits.onSave}>
        {copy.common.save}
      </Button>
    </>
  );
}

type FieldsProps = Omit<BlockPanelProps, "ref" | "block" | "fieldsKey" | "draft" | "edits" | "onClose" | "afterClose" | "onDelete" | "onRule"> & {
  block: PanelBlock;
  instant: boolean;
  onRule: (rule: Reminder, name: string) => void;
  onRelated: (record: RelatedRecord) => void;
};

function PanelFields({ block, instant, timeZone, nameError, onName, onCommitName, onValue, onTimes, onRule, onRelated }: FieldsProps) {
  const nameId = useId();
  const notesId = useId();
  const notesBoxId = useId();
  const saved = block.id !== null;
  const save: SaveField = (field, value) => onValue(field.key as PanelKey, value);
  const property = (field: FieldDefinition) => (
    <PanelProperty key={field.key} field={field} value={block[field.key as keyof BlockValues]} recordId={block.id ?? undefined} related={block.related} onRelated={onRelated} onSave={save} />
  );
  return (
    <div className="flex flex-col gap-calendar-panel-gap">
      <div data-slot="panel-name" className="relative min-w-0">
        <label htmlFor={nameId} className="sr-only">
          {words.name}
        </label>
        {saved ? (
          <EntityInlineField type={blockType} id={nameId} field={nameField} value={block.name} onSave={save} />
        ) : (
          <DraftName id={nameId} value={block.name} error={nameError} onChange={onName} onCommit={onCommitName} />
        )}
      </div>
      <WhenFields times={block.times} timeZone={timeZone} onSave={onTimes} />
      <div data-slot="record-properties" className="flex flex-col">
        {block.rule && <RepeatField rule={block.rule} instant={instant || !saved} onSave={(rule) => onRule(rule, block.name)} />}
        {property(colorField)}
        {property(linksField)}
      </div>
      <section aria-labelledby={notesId} className="flex flex-col gap-label">
        <h3 id={notesId} className="text-field-label text-faint">
          {notesField.label}
        </h3>
        <EntityInlineField
          type={blockType}
          id={notesBoxId}
          recordId={block.id ?? undefined}
          field={notesField}
          value={block.notes}
          placeholder={notesField.placeholder}
          saveOn={saved ? undefined : "change"}
          onSave={save}
        />
      </section>
    </div>
  );
}

interface PanelPropertyProps {
  field: FieldDefinition;
  value: unknown;
  recordId?: string;
  related?: EntityRecord["related"];
  onRelated: (record: RelatedRecord) => void;
  onSave: SaveField;
}

function PanelProperty({ field, value, recordId, related, onRelated, onSave }: PanelPropertyProps) {
  const id = useId();
  return (
    <RecordProperty label={field.label} htmlFor={id}>
      <EntityInlineField
        type={blockType}
        id={id}
        recordId={recordId}
        related={related}
        onRelated={onRelated}
        field={field}
        value={value}
        placeholder={field.placeholder ?? copy.common.none}
        onSave={onSave}
      />
    </RecordProperty>
  );
}

function RepeatField({ rule, instant, onSave }: { rule: Reminder; instant: boolean; onSave: (rule: Reminder) => void }) {
  const id = useId();
  return <RepeatFields id={id} name={inputName(blockType.slug, "repeat")} reminder={rule} property instant={instant} onSave={onSave} />;
}

interface DraftNameProps {
  id: string;
  value: string;
  error: string | null;
  onChange: (name: string) => void;
  onCommit: () => void;
}

function DraftName({ id, value, error, onChange, onCommit }: DraftNameProps) {
  const box = useRef<HTMLTextAreaElement>(null);
  const errorId = `${id}-error`;
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div data-slot="inline-field" className="min-w-0">
      <LineInput
        ref={box}
        id={id}
        {...nativeInput.text}
        name={inputName(blockType.slug, nameField.key)}
        value={value}
        placeholder={newLabel(blockType)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (isComposing(event) || event.key !== "Enter") return;
          event.preventDefault();
          leaveBox(event.currentTarget);
        }}
        onBlur={onCommit}
      />
      {error && (
        <ErrorText id={errorId} className="mt-label">
          {error}
        </ErrorText>
      )}
    </div>
  );
}

function WhenFields({ times, timeZone, onSave }: { times: BlockTimes; timeZone: string; onSave: (times: BlockTimes) => Promise<string | null> }) {
  const dayId = useId();
  const startId = useId();
  const endId = useId();
  const laterId = `${endId}-later`;
  const span = useMemo(() => spanOf(times, timeZone), [times, timeZone]);
  return (
    <InlineField<Span> id={endId} value={span} equals={sameSpan} onSave={(next) => onSave(timesOf(next, timeZone))} className="flex flex-col gap-label">
      {(control) => {
        const at = control.value;
        const later = daysLater(at.bottom);
        const moved = (top: number): Span => ({ ...at, top, bottom: top + at.bottom - at.top });
        const ended = (end: number): Span => ({ ...at, bottom: endAfter(at.top, end) });
        return (
          <>
            <div data-slot="block-when" data-field-look="" className="relative flex flex-wrap items-center gap-inline">
              <label htmlFor={dayId} className="sr-only">
                {copy.common.date}
              </label>
              <DayChip id={dayId} day={at.day} onChange={(day) => control.onChange({ ...at, day })} onPick={(day) => void control.commit({ ...at, day })} />
              <div className="flex min-w-block-times flex-1 items-center gap-inline">
                <ClockBox
                  id={startId}
                  label={words.start}
                  name={inputName(blockType.slug, "start")}
                  minutes={at.top}
                  onChange={(top) => control.onChange(moved(top))}
                  onPick={(top) => void control.commit(moved(top))}
                />
                <span aria-hidden className="text-faint">
                  {copy.calendar.timeTo}
                </span>
                <ClockBox
                  id={endId}
                  label={words.end}
                  name={inputName(blockType.slug, "end")}
                  minutes={at.bottom}
                  ends
                  invalid={control.invalid}
                  describedBy={[later > 0 ? laterId : null, control.describedBy].filter(Boolean).join(" ") || undefined}
                  onChange={(end) => control.onChange(ended(end))}
                  onPick={(end) => void control.commit(ended(end))}
                />
              </div>
            </div>
            {later > 0 && (
              <p id={laterId} className="text-caption text-muted-foreground">
                {copy.calendar.endsLater(later)}
              </p>
            )}
          </>
        );
      }}
    </InlineField>
  );
}

function DayChip({ id, day, onChange, onPick }: { id: string; day: string; onChange: (day: string) => void; onPick: (day: string) => void }) {
  const today = useToday();
  const picks = usePicks(onPick);
  return (
    <span
      data-slot="day-chip"
      className="relative inline-flex h-chip shrink-0 items-center rounded-chip bg-muted px-chip-x text-chip text-muted-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
    >
      <span aria-hidden className="truncate">
        {readDate(day, today)}
      </span>
      <input
        ref={picks.ref}
        id={id}
        name={inputName(blockType.slug, "day")}
        type="date"
        required
        value={day}
        className="absolute inset-0 size-full rounded-chip opacity-0"
        onClick={(event) => event.currentTarget.showPicker?.()}
        onKeyDown={picks.onKeyDown}
        onBlur={picks.onBlur}
        onChange={(event) => {
          if (event.target.value !== "") onChange(event.target.value);
        }}
      />
    </span>
  );
}

interface ClockBoxProps {
  id: string;
  label: string;
  name: string;
  minutes: number;
  ends?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange: (minutes: number) => void;
  onPick: (minutes: number) => void;
}

function ClockBox({ id, label, name, minutes, ends = false, invalid = false, describedBy, onChange, onPick }: ClockBoxProps) {
  const read = (clock: string) => {
    const typed = clockMinutes(clock);
    return ends && typed === 0 ? minutesInDay : typed;
  };
  const picks = usePicks((clock) => onPick(read(clock)));
  return (
    <DateBox time className="flex-1">
      <Input
        aria-label={label}
        ref={picks.ref}
        id={id}
        name={name}
        type="time"
        className="w-full"
        value={wallClock(minutes)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onKeyDown={picks.onKeyDown}
        onBlur={picks.onBlur}
        onChange={(event) => {
          if (event.target.value !== "") onChange(read(event.target.value));
        }}
      />
    </DateBox>
  );
}
