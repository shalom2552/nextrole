import { type BlockTimes, blockType, clockMinutes, copy, type EntityRecord, type FieldDefinition, minutesInDay, type RelatedRecord, type Reminder, wallClock, wallInstant } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { DialogViewBody, ResponsiveDialog, useDialogDraft } from "../components/ResponsiveDialog";
import { showErrorToast } from "../undo/undo";
import { EntityInlineField, type SaveField } from "../entities/EntityInlineField";
import { DateControl, usePicks } from "../entities/fields/controls";
import { RepeatFields } from "../entities/fields/RepeatFields";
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

export interface PanelDraft {
  fresh: number;
  dirty: boolean;
  onSave: () => void;
  onCancel: () => void;
}

export type PanelKey = "name" | keyof BlockValues;

interface BlockPanelProps {
  block: PanelBlock | null;
  draft: PanelDraft | null;
  timeZone: string;
  draftName: string;
  draftError: string | null;
  onDraftName: (name: string) => void;
  onCommitDraft: (key: string) => void;
  onDropDraft: (key: string) => void;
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
const linkFields = [fieldOf("application"), fieldOf("contact")];
const notesField = fieldOf("notes");
const dayField = { key: "day", label: copy.common.date, kind: "date" } as const;

const sameSpan = (a: Span, b: Span) => a.day === b.day && a.top === b.top && a.bottom === b.bottom;
const endAfter = (top: number, end: number) => (end < top ? end + minutesInDay : end);
const daysLater = (bottom: number) => Math.max(0, Math.ceil(bottom / minutesInDay) - 1);

const timesOf = (span: Span, timeZone: string): BlockTimes =>
  span.bottom > span.top ? spanTimes(span, timeZone) : { start: wallInstant(span.day, span.top, timeZone), end: wallInstant(span.day, span.bottom, timeZone) };

export const holdsMore = (block: PanelBlock) => block.id === null && (block.application !== null || block.contact !== null || block.notes !== null);

function kindOf(block: PanelBlock): string {
  if (block.id === null) return copy.records.page.new(copy.terms.block);
  return block.rule && block.rule.repeat !== "never" ? copy.calendar.repeatingBlock : copy.terms.block.title.one;
}

export function BlockPanel({ block, draft: edits, onClose, afterClose, onDelete, ...props }: BlockPanelProps) {
  const [held, setHeld] = useState(block);
  if (block && block !== held) setHeld(block);
  const shown = block ?? held;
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
      side
      routed
      open={block !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      heading={shown && <p className="min-w-0 truncate text-field-label text-faint">{kindOf(shown)}</p>}
      autoFocus={draft}
      focusFirstOnPhone={draft}
      afterClose={() => afterClose(shownId)}
      headEnd={!draft && <IconButton label={copy.records.delete.action(copy.terms.block)} icon={Trash2Icon} size="icon" onClick={onDelete} />}
    >
      {shown && (
        <DialogViewBody footer={edits?.dirty && <DraftBar draft={edits} />}>
          <DraftMark dirty={edits?.dirty === true || holdsMore(shown)} />
          <PanelFields
            key={`${shown.key}:${edits?.fresh ?? 0}`}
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

function DraftMark({ dirty }: { dirty: boolean }) {
  useDialogDraft(dirty);
  return null;
}

function DraftBar({ draft }: { draft: PanelDraft }) {
  return (
    <>
      <Button variant="outline" data-draft="" onClick={draft.onCancel}>
        {copy.common.cancel}
      </Button>
      <Button data-draft="" onClick={draft.onSave}>
        {copy.common.save}
      </Button>
    </>
  );
}

type FieldsProps = Omit<BlockPanelProps, "block" | "draft" | "onClose" | "afterClose" | "onDelete" | "onRule"> & {
  block: PanelBlock;
  instant: boolean;
  onRule: (rule: Reminder, name: string) => void;
  onRelated: (record: RelatedRecord) => void;
};

function PanelFields({ block, instant, timeZone, draftName, draftError, onDraftName, onCommitDraft, onDropDraft, onValue, onTimes, onRule, onRelated }: FieldsProps) {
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
          <DraftName key={block.key} id={nameId} value={draftName} error={draftError} onChange={onDraftName} onCommit={() => onCommitDraft(block.key)} onDrop={() => onDropDraft(block.key)} />
        )}
      </div>
      <WhenFields times={block.times} timeZone={timeZone} onSave={onTimes} />
      <div data-slot="record-properties" className="flex flex-col">
        {block.rule && <RepeatField rule={block.rule} instant={instant} onSave={(rule) => onRule(rule, block.name)} />}
        {property(colorField)}
        {linkFields.map(property)}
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
          saveOn={instant ? "change" : undefined}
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
  onDrop: () => void;
}

function DraftName({ id, value, error, onChange, onCommit, onDrop }: DraftNameProps) {
  const box = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const errorId = `${id}-error`;
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <div data-slot="inline-field" data-editing="" className="min-w-0">
      <LineInput
        ref={box}
        id={id}
        {...nativeInput.text}
        name={inputName(blockType.slug, nameField.key)}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (isComposing(event)) return;
          if (event.key === "Escape") onDrop();
          if (event.key === "Enter") {
            event.preventDefault();
            leaveBox(event.currentTarget);
          }
        }}
        onBlur={() => mounted.current && onCommit()}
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
        const onDay = (next: unknown) => (typeof next === "string" ? { ...at, day: next } : null);
        const ended = (end: number): Span => ({ ...at, bottom: endAfter(at.top, end) });
        return (
          <>
            <div data-slot="block-when" data-field-look="" className="relative flex flex-col items-start gap-label">
              <label htmlFor={dayId} className="sr-only">
                {copy.common.date}
              </label>
              <DateControl
                id={dayId}
                name={inputName(blockType.slug, dayField.key)}
                field={dayField}
                value={at.day}
                invalid={false}
                required
                inPlace
                picksSave
                onChange={(next) => {
                  const day = onDay(next);
                  if (day) control.onChange(day);
                }}
                onCommit={async (next) => {
                  const day = onDay(next);
                  return day ? control.commit(day) : false;
                }}
              />
              <div className="flex min-w-0 items-center gap-inline self-stretch">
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
