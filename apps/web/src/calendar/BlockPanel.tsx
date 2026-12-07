import { type BlockTimes, blockType, copy, type FieldDefinition, minutesInDay, wallInstant, zonedWall } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { focusLost } from "@/lib/focus-lost";
import { DateBox } from "../components/DateBox";
import { ErrorText } from "../components/ErrorText";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { RecordProperty } from "../components/RecordLayout";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { EntityInlineField } from "../entities/EntityInlineField";
import { DateControl, usePicks } from "../entities/fields/controls";
import { spanTimes } from "./layout";

export interface PanelBlock {
  id: string | null;
  key: string;
  name: string;
  times: BlockTimes;
  color: string | null;
}

interface BlockPanelProps {
  block: PanelBlock | null;
  timeZone: string;
  draftName: string;
  draftError: string | null;
  onDraftName: (name: string) => void;
  onCommitDraft: (key: string) => void;
  onDropDraft: (key: string) => void;
  onName: (name: unknown) => Promise<string | null>;
  onTimes: (times: BlockTimes) => Promise<string | null>;
  onColor: (color: unknown) => Promise<string | null>;
  onDelete: () => void;
  onClose: () => void;
  afterClose: (id: string | null) => void;
}

interface Wall {
  day: string;
  from: number;
  to: number;
}

const words = copy.records.blocks;
const fieldOf = (key: string) => blockType.fields.find((field) => field.key === key) as FieldDefinition;
const nameField = fieldOf("name");
const colorField = fieldOf("color");
const dayField = { key: "day", label: copy.common.date, kind: "date" } as const;

const pad = (part: number) => String(part).padStart(2, "0");
const clockOf = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const sameWall = (a: Wall, b: Wall) => a.day === b.day && a.from === b.from && a.to === b.to;

function wallOf({ start, end }: BlockTimes, timeZone: string): Wall {
  const from = zonedWall(start, timeZone);
  const to = zonedWall(end, timeZone);
  return { day: from.day, from: from.minutes, to: to.day > from.day && to.minutes === 0 ? minutesInDay : to.minutes };
}

const timesOf = ({ day, from, to }: Wall, timeZone: string): BlockTimes =>
  to > from ? spanTimes({ day, top: from, bottom: to }, timeZone) : { start: wallInstant(day, from, timeZone), end: wallInstant(day, to, timeZone) };

export function BlockPanel({ block, onClose, afterClose, onDelete, ...props }: BlockPanelProps) {
  const [held, setHeld] = useState(block);
  if (block && block !== held) setHeld(block);
  const shown = block ?? held;
  const draft = shown?.id === null;
  const nameId = useId();
  const wasDraft = useRef(draft);
  const shownId = shown?.id ?? null;
  const closed = block === null;

  useEffect(() => {
    if (!closed) return;
    const frame = requestAnimationFrame(() => afterClose(shownId));
    return () => cancelAnimationFrame(frame);
  }, [closed, shownId, afterClose]);

  useLayoutEffect(() => {
    const was = wasDraft.current;
    wasDraft.current = draft;
    if (was && !draft && focusLost()) document.getElementById(nameId)?.focus({ preventScroll: true });
  }, [draft, nameId]);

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
          <PanelFields block={shown} nameId={nameId} {...props} />
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}

type FieldsProps = Omit<BlockPanelProps, "block" | "onClose" | "afterClose" | "onDelete"> & { block: PanelBlock; nameId: string };

function PanelFields({ block, nameId, timeZone, draftName, draftError, onDraftName, onCommitDraft, onDropDraft, onName, onTimes, onColor }: FieldsProps) {
  const colorId = useId();
  return (
    <div data-slot="record-properties" className="flex flex-col">
      <RecordProperty label={words.name} htmlFor={nameId}>
        {block.id === null ? (
          <DraftName key={block.key} id={nameId} value={draftName} error={draftError} onChange={onDraftName} onCommit={() => onCommitDraft(block.key)} onDrop={() => onDropDraft(block.key)} />
        ) : (
          <EntityInlineField type={blockType} id={nameId} field={nameField} value={block.name} onSave={(_, name) => onName(name)} />
        )}
      </RecordProperty>
      <WhenFields times={block.times} timeZone={timeZone} onSave={onTimes} />
      <RecordProperty label={words.color} htmlFor={colorId}>
        <EntityInlineField type={blockType} id={colorId} field={colorField} value={block.color} placeholder={colorField.placeholder} onSave={(_, color) => onColor(color)} />
      </RecordProperty>
    </div>
  );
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
  const wall = useMemo(() => wallOf(times, timeZone), [times, timeZone]);
  return (
    <InlineField<Wall>
      id={endId}
      value={wall}
      equals={sameWall}
      onSave={(next) => onSave(timesOf(next, timeZone))}
      className="flex flex-col [&>[role=alert]]:ms-(--spacing-property-label) [&>[role=alert]]:ps-property-gap"
    >
      {(control) => {
        const at = control.value;
        const moved = (from: number): Wall => ({ ...at, from, to: Math.min(minutesInDay, from + at.to - at.from) });
        const onDay = (next: unknown) => (typeof next === "string" ? { ...at, day: next } : null);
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
              <ClockBox id={startId} name={inputName(blockType.slug, "start")} minutes={at.from} onChange={(from) => control.onChange(moved(from))} onPick={(from) => void control.commit(moved(from))} />
            </RecordProperty>
            <RecordProperty label={words.end} htmlFor={endId}>
              <ClockBox
                id={endId}
                name={inputName(blockType.slug, "end")}
                minutes={at.to}
                ends
                invalid={control.invalid}
                describedBy={control.describedBy}
                onChange={(to) => control.onChange({ ...at, to })}
                onPick={(to) => void control.commit({ ...at, to })}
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
  invalid?: boolean;
  describedBy?: string;
  onChange: (minutes: number) => void;
  onPick: (minutes: number) => void;
}

function ClockBox({ id, name, minutes, ends = false, invalid = false, describedBy, onChange, onPick }: ClockBoxProps) {
  const read = (clock: string) => {
    const typed = minutesOf(clock);
    return ends && typed === 0 ? minutesInDay : typed;
  };
  const picks = usePicks((clock) => onPick(read(clock)));
  return (
    <div data-slot="day-time">
    <DateBox time>
      <Input
        ref={picks.ref}
        id={id}
        name={name}
        type="time"
        className="w-input-date"
        value={clockOf(minutes)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onKeyDown={picks.onKeyDown}
        onBlur={picks.onBlur}
        onChange={(event) => {
          if (event.target.value !== "") onChange(read(event.target.value));
        }}
      />
    </DateBox>
    </div>
  );
}
