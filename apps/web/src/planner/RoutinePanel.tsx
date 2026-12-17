import { type BlockTimes, copy, type WeekStart } from "@nextrole/shared";
import { type Ref, useId, useMemo } from "react";
import type { DialogDraft, DialogHandle } from "../components/ResponsiveDialog";
import { SegmentedToggles } from "../components/SegmentedControl";
import type { SaveField } from "../entities/EntityInlineField";
import { weekdayOptions } from "../entities/fields/RepeatFields";
import { colorField } from "../calendar/block-fields";
import { type FramedBlock, NameField, PanelFrame, PanelProperty, panelFieldsLook, WhenFields } from "../calendar/panel-parts";

export interface RoutinePanelBlock extends FramedBlock {
  color: string | null;
  times: BlockTimes;
  days: readonly number[];
}

export type RoutineKey = "name" | "color";

interface RoutinePanelProps {
  ref: Ref<DialogHandle>;
  block: RoutinePanelBlock | null;
  fieldsKey: string | undefined;
  draft: DialogDraft;
  timeZone: string;
  weekStart: WeekStart;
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
  return (
    <PanelFrame ref={ref} block={block} fieldsKey={fieldsKey} draft={draft} kind={kind} onDelete={onDelete} onClose={onClose} afterClose={afterClose}>
      {(shown, key) => <RoutineFields key={key} block={shown} {...props} />}
    </PanelFrame>
  );
}

type FieldsProps = Omit<RoutinePanelProps, "ref" | "block" | "fieldsKey" | "draft" | "onDelete" | "onClose" | "afterClose"> & { block: RoutinePanelBlock };

function RoutineFields({ block, timeZone, weekStart, nameError, onName, onCommitName, onValue, onTimes, onDays }: FieldsProps) {
  const save: SaveField = (field, value) => onValue(field.key as RoutineKey, value);
  return (
    <div className={panelFieldsLook}>
      <NameField block={block} error={nameError} onChange={onName} onCommit={onCommitName} onSave={save} />
      <WhenFields times={block.times} timeZone={timeZone} day={false} onSave={onTimes} />
      <RoutineDays days={block.days} weekStart={weekStart} onDays={onDays} />
      <div data-slot="record-properties" className="flex flex-col">
        <PanelProperty field={colorField} value={block.color} recordId={block.id ?? undefined} onSave={save} />
      </div>
    </div>
  );
}

function RoutineDays({ days, weekStart, onDays }: { days: readonly number[]; weekStart: WeekStart; onDays: (days: number[]) => void }) {
  const headingId = useId();
  const options = useMemo(() => weekdayOptions(weekStart), [weekStart]);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-label">
      <h3 id={headingId} className="text-field-label text-faint">
        {copy.planner.onTheseDays}
      </h3>
      <SegmentedToggles
        label={copy.planner.onTheseDays}
        options={options}
        value={days.map(String)}
        onChange={(picked) => {
          if (picked.length > 0) onDays(picked.map(Number));
        }}
      />
    </section>
  );
}
