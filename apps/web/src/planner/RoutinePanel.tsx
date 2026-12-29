import { type BlockTimes, copy, type RichTextDoc } from "@nextrole/shared";
import { type Ref, useId } from "react";
import type { DialogDraft, DialogHandle } from "../components/ResponsiveDialog";
import { WeekdayToggles } from "../components/WeekdayToggles";
import type { SaveField } from "../entities/EntityInlineField";
import { colorField } from "../calendar/block-fields";
import { type FramedBlock, NameField, NotesSection, PanelFrame, PanelProperty, panelFieldsLook, RemindProperty, useShownSave, WhenFields } from "../calendar/panel-parts";

export interface RoutinePanelBlock extends FramedBlock {
  color: string | null;
  times: BlockTimes;
  days: readonly number[];
  remind: number | null;
  notes: RichTextDoc | null;
}

export type RoutineKey = "name" | "color" | "remind" | "notes";

interface RoutinePanelProps {
  ref: Ref<DialogHandle>;
  block: RoutinePanelBlock | null;
  fieldsKey: string | undefined;
  draft: DialogDraft;
  timeZone: string;
  nameError: string | null;
  onName: (name: string) => void;
  onCommitName: () => void;
  onValue: (key: RoutineKey, value: unknown) => Promise<string | null>;
  onTimes: (times: BlockTimes) => Promise<string | null>;
  onDays: (days: number[]) => void;
  onDelete: () => void;
  onClose: () => void;
  afterClose: (id: string | null) => void;
}

const kind = () => copy.planner.routineBlock;

export function RoutinePanel({ ref, block, fieldsKey, draft, onDelete, onClose, afterClose, ...props }: RoutinePanelProps) {
  const { onValue } = props;
  const saveRemind = useShownSave<number | null>(block !== null, (value) => onValue("remind", value), copy.records.blocks.remindError);
  return (
    <PanelFrame ref={ref} block={block} fieldsKey={fieldsKey} draft={draft} kind={kind} onDelete={onDelete} onClose={onClose} afterClose={afterClose}>
      {(shown, key) => <RoutineFields key={key} block={shown} {...props} onRemind={saveRemind} />}
    </PanelFrame>
  );
}

type FieldsProps = Omit<RoutinePanelProps, "ref" | "block" | "fieldsKey" | "draft" | "onDelete" | "onClose" | "afterClose"> & {
  block: RoutinePanelBlock;
  onRemind: (remind: number | null, name: string) => Promise<void>;
};

function RoutineFields({ block, timeZone, nameError, onName, onCommitName, onValue, onTimes, onDays, onRemind }: FieldsProps) {
  const drafting = block.id === null;
  const save: SaveField = (field, value) => onValue(field.key as RoutineKey, value);
  return (
    <div className={panelFieldsLook}>
      <NameField block={block} error={nameError} onChange={onName} onCommit={onCommitName} onSave={save} />
      <WhenFields times={block.times} timeZone={timeZone} day={false} onSave={onTimes} />
      <RoutineDays days={block.days} onDays={onDays} />
      <div data-slot="record-properties" className="flex flex-col">
        <RemindProperty value={block.remind} instant={drafting} onSave={(remind) => onRemind(remind, block.name)} />
        <PanelProperty field={colorField} value={block.color} recordId={block.id ?? undefined} onSave={save} />
      </div>
      <NotesSection recordId={block.id ?? undefined} value={block.notes} instant={drafting} onSave={save} />
    </div>
  );
}

function RoutineDays({ days, onDays }: { days: readonly number[]; onDays: (days: number[]) => void }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-label">
      <h3 id={headingId} className="text-field-label text-faint">
        {copy.planner.onTheseDays}
      </h3>
      <WeekdayToggles label={copy.planner.onTheseDays} value={days} onChange={onDays} />
    </section>
  );
}
