import { type BlockTimes, blockType, clockMinutes, copy, type EntityRecord, type FieldDefinition, minutesInDay, type RelatedRecord, readDate, wallClock, wallInstant } from "@nextrole/shared";
import { CalendarIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, type Ref, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { leaveBox } from "@/lib/focus-lost";
import { DateBox } from "../components/DateBox";
import { ErrorText } from "../components/ErrorText";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { LeadField } from "../components/LeadField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { RecordProperty } from "../components/RecordLayout";
import { type DialogDraft, type DialogHandle, DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { EntityInlineField, type SaveField } from "../entities/EntityInlineField";
import { usePicks } from "../entities/fields/controls";
import { newLabel } from "../entities/paths";
import { useToday } from "../hooks/use-today";
import { showErrorToast } from "../undo/undo";
import { nameField, notesField } from "./block-fields";
import { type Span, spanOf, spanTimes } from "./layout";

const words = copy.records.blocks;

export interface FramedBlock {
  id: string | null;
  key: string;
  name: string;
}

interface PanelFrameProps<Shown extends FramedBlock> {
  ref: Ref<DialogHandle>;
  block: Shown | null;
  fieldsKey: string | undefined;
  draft: DialogDraft;
  kind: (shown: Shown) => string;
  headEnd?: (shown: Shown) => ReactNode;
  footer?: ReactNode;
  note?: ReactNode;
  onDelete: () => void;
  onClose: () => void;
  afterClose: (id: string | null) => void;
  children: (shown: Shown, fieldsKey: string | undefined) => ReactNode;
}

export function PanelFrame<Shown extends FramedBlock>({ ref, block, fieldsKey, draft, kind, headEnd, footer, note, onDelete, onClose, afterClose, children }: PanelFrameProps<Shown>) {
  const [held, setHeld] = useState({ block, fieldsKey });
  if (block && block !== held.block) setHeld({ block, fieldsKey });
  const shown = block ?? held.block;
  const drafting = shown?.id === null;
  const shownId = shown?.id ? shown.key : null;
  const title = drafting ? copy.records.page.new(copy.terms.block) : shown?.name || copy.terms.block.title.one;
  return (
    <ResponsiveDialog
      ref={ref}
      draft={draft}
      side
      routed
      open={block !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      label={shown ? kind(shown) : undefined}
      autoFocus={drafting}
      focusFirstOnPhone={drafting}
      afterClose={() => afterClose(shownId)}
      headEnd={
        !drafting && (
          <>
            {shown && headEnd?.(shown)}
            <IconButton label={copy.records.delete.action(copy.terms.block)} icon={Trash2Icon} size="icon" onClick={onDelete} />
          </>
        )
      }
    >
      {shown && (
        <DialogViewBody footer={footer} note={note}>
          {children(shown, block ? fieldsKey : held.fieldsKey)}
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}

export const panelFieldsLook = "flex flex-col gap-calendar-panel-gap";

interface NameFieldProps {
  block: FramedBlock;
  error: string | null;
  instant?: boolean;
  onChange: (name: string) => void;
  onCommit: () => void;
  onSave: SaveField;
}

export function NameField({ block, error, instant = false, onChange, onCommit, onSave }: NameFieldProps) {
  const id = useId();
  return (
    <div data-slot="panel-name" className="relative min-w-0">
      <label htmlFor={id} className="sr-only">
        {words.name}
      </label>
      {block.id !== null ? (
        <EntityInlineField type={blockType} id={id} field={nameField} value={block.name} error={error ?? undefined} saveOn={instant ? "change" : undefined} onSave={onSave} />
      ) : (
        <DraftName id={id} value={block.name} error={error} onChange={onChange} onCommit={onCommit} />
      )}
    </div>
  );
}

interface PanelPropertyProps {
  field: FieldDefinition;
  value: unknown;
  recordId?: string;
  copyPart?: string;
  related?: EntityRecord["related"];
  onRelated?: (record: RelatedRecord) => void;
  onSave: SaveField;
}

export function PanelProperty({ field, value, recordId, copyPart, related, onRelated, onSave }: PanelPropertyProps) {
  const id = useId();
  return (
    <RecordProperty label={field.label} htmlFor={id}>
      <EntityInlineField
        type={blockType}
        id={id}
        recordId={recordId}
        copyPart={copyPart}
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

export function useShownSave<Value>(shown: boolean, onSave: (value: Value) => Promise<string | null>, failed: (name: string) => string) {
  const latest = useRef(onSave);
  useLayoutEffect(() => {
    if (shown) latest.current = onSave;
  });
  return useCallback(
    (value: Value, name: string) =>
      latest.current(value).then(
        (refused) => {
          if (refused) showErrorToast(new Error(refused), failed(name));
        },
        (error: unknown) => showErrorToast(error, failed(name)),
      ),
    [failed],
  );
}

export function RemindProperty({ value, instant, onSave }: { value: number | null; instant: boolean; onSave: (value: number | null) => Promise<void> }) {
  const id = useId();
  const switchId = `${id}-switch`;
  const offSwitch = useRef<HTMLButtonElement>(null);
  return (
    <LeadField
      id={id}
      name={inputName(blockType.slug, "remind")}
      label={words.remind}
      value={value ?? 0}
      layout="property"
      labels={switchId}
      off={value === null}
      instant={instant}
      offSwitch={offSwitch}
      beside={<Switch ref={offSwitch} id={switchId} checked={value !== null} className="ms-auto" onCheckedChange={(on) => void onSave(on ? 0 : null)} />}
      onSave={onSave}
    />
  );
}

export function NotesSection({ instant, ...props }: Omit<PanelPropertyProps, "field"> & { instant: boolean }) {
  const titleId = useId();
  const id = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-label">
      <h3 id={titleId} className="text-field-label text-faint">
        {notesField.label}
      </h3>
      <EntityInlineField type={blockType} id={id} field={notesField} placeholder={notesField.placeholder} saveOn={instant ? "change" : undefined} {...props} />
    </section>
  );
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

const sameSpan = (a: Span, b: Span) => a.day === b.day && a.top === b.top && a.bottom === b.bottom;
const endAfter = (top: number, end: number) => (end < top ? end + minutesInDay : end);
const daysLater = (bottom: number) => Math.max(0, Math.ceil(bottom / minutesInDay) - 1);

const timesOf = (span: Span, timeZone: string): BlockTimes =>
  span.bottom > span.top ? spanTimes(span, timeZone) : { start: wallInstant(span.day, span.top, timeZone), end: wallInstant(span.day, span.bottom, timeZone) };

interface WhenFieldsProps {
  times: BlockTimes;
  timeZone: string;
  day?: boolean;
  instant?: boolean;
  error?: string | null;
  onSave: (times: BlockTimes) => Promise<string | null>;
}

export function WhenFields({ times, timeZone, day = true, instant = false, error, onSave }: WhenFieldsProps) {
  const dayId = useId();
  const startId = useId();
  const endId = useId();
  const laterId = `${endId}-later`;
  const span = useMemo(() => spanOf(times, timeZone), [times, timeZone]);
  return (
    <InlineField<Span>
      id={endId}
      value={span}
      equals={sameSpan}
      saveOn={instant ? "change" : undefined}
      error={error ?? undefined}
      onSave={(next) => onSave(timesOf(next, timeZone))}
      className="flex flex-col gap-label"
    >
      {(control) => {
        const at = control.value;
        const later = daysLater(at.bottom);
        const moved = (top: number): Span => ({ ...at, top, bottom: top + at.bottom - at.top });
        const ended = (end: number): Span => ({ ...at, bottom: endAfter(at.top, end) });
        return (
          <>
            <div data-slot="block-when" data-field-look="" className="relative flex flex-wrap items-center gap-buttons">
              {day && (
                <>
                  <label htmlFor={dayId} className="sr-only">
                    {copy.common.date}
                  </label>
                  <DayChip id={dayId} day={at.day} onChange={(picked) => control.onChange({ ...at, day: picked })} onPick={(picked) => void control.commit({ ...at, day: picked })} />
                </>
              )}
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
      className="relative inline-flex h-control shrink-0 items-center gap-icon-label rounded-control border border-input bg-transparent px-input-x text-body text-foreground transition-colors hover:border-control-edge has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
    >
      <CalendarIcon aria-hidden className="size-icon shrink-0 text-muted-foreground" />
      <span aria-hidden className="truncate tabular-nums">
        {readDate(day, today, { dated: true })}
      </span>
      <input
        ref={picks.ref}
        id={id}
        name={inputName(blockType.slug, "day")}
        type="date"
        required
        value={day}
        className="absolute inset-0 size-full cursor-pointer rounded-control opacity-0"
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
