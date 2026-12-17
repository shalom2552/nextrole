import { type BlockTimes, blockType, copy, type EntityRecord, type RelatedRecord, type Reminder, type RoutineStatus } from "@nextrole/shared";
import { ArrowUpRightIcon } from "lucide-react";
import { type Ref, useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LoadingQuery } from "../api/query-client";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { inputName } from "../components/native-input";
import type { DialogDraft, DialogHandle } from "../components/ResponsiveDialog";
import { EntityInlineField, type SaveField } from "../entities/EntityInlineField";
import { RepeatFields } from "../entities/fields/RepeatFields";
import { useBelow } from "../hooks/use-below";
import { useLast } from "../hooks/use-last";
import { plannerPath, routineBlockIn } from "../planner/paths";
import { showErrorToast } from "../undo/undo";
import type { BlockValues } from "./block-draft";
import { colorField, linksField, notesField } from "./block-fields";
import { NameField, PanelFrame, PanelProperty, panelFieldsLook, WhenFields } from "./panel-parts";

export interface PanelBlock extends BlockValues {
  id: string | null;
  key: string;
  name: string;
  times: BlockTimes;
  rule?: Reminder | null;
  routine?: RoutineStatus;
  related?: EntityRecord["related"];
}

interface PanelEdits {
  dirty: boolean;
  invalid: boolean;
  wholeOnly: boolean;
  onSave: () => void;
  onCancel: () => void;
}

export type PanelKey = "name" | keyof BlockValues;

interface BlockPanelProps {
  ref: Ref<DialogHandle>;
  block: PanelBlock | null;
  fieldsKey: string | undefined;
  fresh: number;
  draft: DialogDraft;
  edits: PanelEdits | null;
  load: LoadingQuery;
  timeZone: string;
  nameError: string | null;
  timesError: string | null;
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

function kindOf(block: PanelBlock): string {
  if (block.id === null) return copy.records.page.new(copy.terms.block);
  if (block.routine) return copy.calendar.fromRoutine;
  return block.rule && block.rule.repeat !== "never" ? copy.calendar.repeatingBlock : copy.calendar.oneOffBlock;
}

const plannerLink = (shown: PanelBlock) =>
  shown.routine === "live" && shown.id && <IconButton label={copy.calendar.openPlanner} icon={ArrowUpRightIcon} size="icon" to={plannerPath} search={routineBlockIn(shown.id)} />;

export function BlockPanel({ ref, block, fieldsKey, fresh, draft, edits, load, onClose, afterClose, onDelete, ...props }: BlockPanelProps) {
  const phone = useBelow("md");
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const onRelated = useCallback((record: RelatedRecord) => setPicked((was) => ({ ...was, [record.id]: record })), []);
  const shownFresh = useLast(block ? fresh : null);
  const lastEdits = useLast(block ? (edits ?? false) : null);
  const shownEdits = block ? edits : lastEdits ? { ...lastEdits, dirty: false, invalid: false } : null;

  const shownRule = useRef(props.onRule);
  useLayoutEffect(() => {
    if (block) shownRule.current = props.onRule;
  });
  const saveRule = useCallback(
    (rule: Reminder, name: string) =>
      shownRule.current(rule).then(
        (refused) => {
          if (refused) showErrorToast(new Error(refused), words.repeatError(name));
        },
        (error: unknown) => showErrorToast(error, words.repeatError(name)),
      ),
    [],
  );

  return (
    <PanelFrame
      ref={ref}
      block={block}
      fieldsKey={fieldsKey}
      draft={draft}
      kind={kindOf}
      headEnd={plannerLink}
      footer={shownEdits && <DraftBar edits={shownEdits} />}
      note={!phone && shownEdits?.wholeOnly && <p className="text-caption text-muted-foreground">{copy.calendar.repeatScope.saveWholeHint}</p>}
      onDelete={onDelete}
      onClose={onClose}
      afterClose={afterClose}
    >
      {(shown, key) => (
        <Loaded query={load} title={copy.common.loadError(blockType.labels.title.one)} loading={<LoadingBlock size="card" />}>
          {() => (
            <PanelFields key={`${key}:${shownFresh}`} block={{ ...shown, related: { ...shown.related, ...picked } }} instant={shownEdits !== null} {...props} onRule={saveRule} onRelated={onRelated} />
          )}
        </Loaded>
      )}
    </PanelFrame>
  );
}

function DraftBar({ edits }: { edits: PanelEdits }) {
  return (
    <>
      <Button variant="outline" disabled={!edits.dirty && !edits.invalid} onClick={edits.onCancel}>
        {copy.common.cancel}
      </Button>
      <Button disabled={!edits.dirty || edits.invalid} onClick={edits.onSave}>
        {copy.common.save}
      </Button>
    </>
  );
}

type FieldsProps = Pick<BlockPanelProps, "timeZone" | "nameError" | "timesError" | "onName" | "onCommitName" | "onValue" | "onTimes"> & {
  block: PanelBlock;
  instant: boolean;
  onRule: (rule: Reminder, name: string) => Promise<void>;
  onRelated: (record: RelatedRecord) => void;
};

function PanelFields({ block, instant, timeZone, nameError, timesError, onName, onCommitName, onValue, onTimes, onRule, onRelated }: FieldsProps) {
  const notesId = useId();
  const notesBoxId = useId();
  const saved = block.id !== null;
  const held = { recordId: block.id ?? undefined, copyPart: block.routine && block.key };
  const save: SaveField = (field, value) => onValue(field.key as PanelKey, value);
  const property = (field: typeof colorField) => (
    <PanelProperty key={field.key} field={field} value={block[field.key as keyof BlockValues]} {...held} related={block.related} onRelated={onRelated} onSave={save} />
  );
  return (
    <div className={panelFieldsLook}>
      <NameField block={block} error={nameError} instant={instant} onChange={onName} onCommit={onCommitName} onSave={save} />
      <WhenFields times={block.times} timeZone={timeZone} instant={instant} error={timesError} onSave={onTimes} />
      <div data-slot="record-properties" className="flex flex-col">
        {block.rule && !block.routine && <RepeatField rule={block.rule} instant={instant || !saved} onSave={(rule) => onRule(rule, block.name)} />}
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
          {...held}
          field={notesField}
          value={block.notes}
          placeholder={notesField.placeholder}
          saveOn={saved && !instant ? undefined : "change"}
          onSave={save}
        />
      </section>
    </div>
  );
}

function RepeatField({ rule, instant, onSave }: { rule: Reminder; instant: boolean; onSave: (rule: Reminder) => Promise<void> }) {
  const id = useId();
  return <RepeatFields id={id} name={inputName(blockType.slug, "repeat")} reminder={rule} property instant={instant} onSave={onSave} />;
}
