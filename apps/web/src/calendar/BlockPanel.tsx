import { type BlockTimes, blockType, clockMinutes, copy, type FieldDefinition, minutesInDay, type OccurrenceScope, type Reminder, wallClock, wallInstant } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { focusLost } from "@/lib/focus-lost";
import { ChoiceField } from "../components/ChoiceField";
import { DateBox } from "../components/DateBox";
import { ErrorText } from "../components/ErrorText";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { RecordProperty } from "../components/RecordLayout";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { showErrorToast } from "../undo/undo";
import { EntityInlineField } from "../entities/EntityInlineField";
import { DateControl, usePicks } from "../entities/fields/controls";
import { RepeatFields } from "../entities/fields/RepeatFields";
import { type Span, spanOf, spanTimes } from "./layout";

export interface PanelBlock {
  id: string | null;
  key: string;
  name: string;
  times: BlockTimes;
  color: string | null;
  rule?: Reminder | null;
}

export interface AppliesTo {
  scope: OccurrenceScope;
  choices: readonly OccurrenceScope[];
  past: boolean;
  onChange: (scope: OccurrenceScope) => void;
}

interface BlockPanelProps {
  block: PanelBlock | null;
  appliesTo: AppliesTo | null;
  timeZone: string;
  draftName: string;
  draftError: string | null;
  onDraftName: (name: string) => void;
  onCommitDraft: (key: string) => void;
  onDropDraft: (key: string) => void;
  onName: (name: unknown) => Promise<string | null>;
  onTimes: (times: BlockTimes) => Promise<string | null>;
  onColor: (color: unknown) => Promise<string | null>;
  onRule: (rule: Reminder) => Promise<string | null>;
  onDelete: () => void;
  onClose: () => void;
  afterClose: (id: string | null) => void;
}

const words = copy.records.blocks;
const scopeWords = copy.calendar.repeatScope;
const fieldOf = (key: string) => blockType.fields.find((field) => field.key === key) as FieldDefinition;
const nameField = fieldOf("name");
const colorField = fieldOf("color");
const dayField = { key: "day", label: copy.common.date, kind: "date" } as const;

const sameSpan = (a: Span, b: Span) => a.day === b.day && a.top === b.top && a.bottom === b.bottom;
const endAfter = (top: number, end: number) => (end < top ? end + minutesInDay : end);
const daysLater = (bottom: number) => Math.max(0, Math.ceil(bottom / minutesInDay) - 1);

const timesOf = (span: Span, timeZone: string): BlockTimes =>
  span.bottom > span.top ? spanTimes(span, timeZone) : { start: wallInstant(span.day, span.top, timeZone), end: wallInstant(span.day, span.bottom, timeZone) };

export function BlockPanel({ block, onClose, afterClose, onDelete, ...props }: BlockPanelProps) {
  const [held, setHeld] = useState(block);
  if (block && block !== held) setHeld(block);
  const shown = block ?? held;
  const draft = shown?.id === null;
  const nameId = useId();
  const wasDraft = useRef(draft);
  const shownId = shown?.id ? shown.key : null;

  useLayoutEffect(() => {
    const was = wasDraft.current;
    wasDraft.current = draft;
    if (was && !draft && focusLost()) document.getElementById(nameId)?.focus({ preventScroll: true });
  }, [draft, nameId]);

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
      autoFocus={draft}
      focusFirstOnPhone={draft}
      afterClose={() => afterClose(shownId)}
      headEnd={!draft && <IconButton label={copy.records.delete.action(copy.terms.block)} icon={Trash2Icon} size="icon" onClick={onDelete} />}
    >
      {shown && (
        <DialogViewBody>
          <PanelFields block={shown} nameId={nameId} {...props} onRule={saveRule} />
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}

type FieldsProps = Omit<BlockPanelProps, "block" | "onClose" | "afterClose" | "onDelete" | "onRule"> & { block: PanelBlock; nameId: string; onRule: (rule: Reminder, name: string) => void };

function PanelFields({ block, nameId, appliesTo, timeZone, draftName, draftError, onDraftName, onCommitDraft, onDropDraft, onName, onTimes, onColor, onRule }: FieldsProps) {
  const colorId = useId();
  const scopeId = useId();
  return (
    <div data-slot="record-properties" className="flex flex-col">
      {appliesTo && (
        <RecordProperty label={words.appliesTo} htmlFor={scopeId}>
          <ChoiceField
            id={scopeId}
            label={words.appliesTo}
            value={appliesTo.scope}
            choices={appliesTo.choices.map((value) => ({ value, label: scopeWords[value] }))}
            onSave={(scope) => {
              appliesTo.onChange(scope);
              return null;
            }}
          />
        </RecordProperty>
      )}
      <RecordProperty label={words.name} htmlFor={nameId}>
        {block.id === null ? (
          <DraftName key={block.key} id={nameId} value={draftName} error={draftError} onChange={onDraftName} onCommit={() => onCommitDraft(block.key)} onDrop={() => onDropDraft(block.key)} />
        ) : (
          <EntityInlineField type={blockType} id={nameId} field={nameField} value={block.name} onSave={(_, name) => onName(name)} />
        )}
      </RecordProperty>
      <WhenFields times={block.times} timeZone={timeZone} onSave={onTimes} />
      {block.rule && (
        <RepeatField
          key={block.key}
          rule={block.rule}
          note={appliesTo && appliesTo.scope !== "all" ? (appliesTo.past ? copy.records.blocks.ruleFrom.today : copy.records.blocks.ruleFrom.day) : undefined}
          onSave={(rule) => onRule(rule, block.name)}
        />
      )}
      <RecordProperty label={words.color} htmlFor={colorId}>
        <EntityInlineField type={blockType} id={colorId} field={colorField} value={block.color} placeholder={colorField.placeholder} onSave={(_, color) => onColor(color)} />
      </RecordProperty>
    </div>
  );
}

function RepeatField({ rule, note, onSave }: { rule: Reminder; note: string | undefined; onSave: (rule: Reminder) => void }) {
  const id = useId();
  return <RepeatFields id={id} name={inputName(blockType.slug, "repeat")} reminder={rule} property note={note} onSave={onSave} />;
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
            onCommit();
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
  const span = useMemo(() => spanOf(times, timeZone), [times, timeZone]);
  return (
    <InlineField<Span>
      id={endId}
      value={span}
      equals={sameSpan}
      onSave={(next) => onSave(timesOf(next, timeZone))}
      className="flex flex-col [&>[role=alert]]:ms-(--spacing-property-label) [&>[role=alert]]:ps-property-gap"
    >
      {(control) => {
        const at = control.value;
        const moved = (top: number): Span => ({ ...at, top, bottom: top + at.bottom - at.top });
        const onDay = (next: unknown) => (typeof next === "string" ? { ...at, day: next } : null);
        const ended = (end: number): Span => ({ ...at, bottom: endAfter(at.top, end) });
        return (
          <>
            <RecordProperty label={copy.common.date} htmlFor={dayId}>
              <div data-slot="day-time">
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
              </div>
            </RecordProperty>
            <RecordProperty label={words.start} htmlFor={startId}>
              <ClockBox id={startId} name={inputName(blockType.slug, "start")} minutes={at.top} onChange={(top) => control.onChange(moved(top))} onPick={(top) => void control.commit(moved(top))} />
            </RecordProperty>
            <RecordProperty label={words.end} htmlFor={endId}>
              <ClockBox
                id={endId}
                name={inputName(blockType.slug, "end")}
                minutes={at.bottom}
                ends
                later={daysLater(at.bottom)}
                invalid={control.invalid}
                describedBy={control.describedBy}
                onChange={(end) => control.onChange(ended(end))}
                onPick={(end) => void control.commit(ended(end))}
              />
            </RecordProperty>
          </>
        );
      }}
    </InlineField>
  );
}

interface ClockBoxProps {
  id: string;
  name: string;
  minutes: number;
  ends?: boolean;
  later?: number;
  invalid?: boolean;
  describedBy?: string;
  onChange: (minutes: number) => void;
  onPick: (minutes: number) => void;
}

function ClockBox({ id, name, minutes, ends = false, later = 0, invalid = false, describedBy, onChange, onPick }: ClockBoxProps) {
  const read = (clock: string) => {
    const typed = clockMinutes(clock);
    return ends && typed === 0 ? minutesInDay : typed;
  };
  const picks = usePicks((clock) => onPick(read(clock)));
  const laterId = `${id}-later`;
  return (
    <div data-slot="day-time">
      <DateBox time>
        <Input
          ref={picks.ref}
          id={id}
          name={name}
          type="time"
          className="w-input-date"
          value={wallClock(minutes)}
          aria-invalid={invalid || undefined}
          aria-describedby={[later > 0 ? laterId : null, describedBy].filter(Boolean).join(" ") || undefined}
          onKeyDown={picks.onKeyDown}
          onBlur={picks.onBlur}
          onChange={(event) => {
            if (event.target.value !== "") onChange(read(event.target.value));
          }}
        />
      </DateBox>
      {later > 0 && (
        <p id={laterId} className="mt-label text-caption text-muted-foreground">
          {copy.calendar.endsLater(later)}
        </p>
      )}
    </div>
  );
}
