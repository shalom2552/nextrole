import {
  applicationStageField as stageField,
  copy,
  type FieldErrors,
  parseStageHistoryEntry,
  type StageHistoryEntry,
  type StageHistoryPatch,
  stageHistoryLabels,
} from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, failureMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { Loaded } from "../components/LoadError";
import { inputName } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { SettingRow } from "../components/SettingRow";
import { TitledCard } from "../components/TitledCard";
import { DateTimeInput, fromLocalDateTime, localDateTime } from "../entities/fields/controls";
import { OptionCell } from "../entities/fields/cells";
import { formatDuration, formatInstantDay } from "../entities/fields/day";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { OptionPicker } from "../option-lists/OptionPicker";
import { useAddStageHistoryEntry, useDeleteStageHistoryEntry, useEditStageHistoryEntry, useStageHistory } from "./stage-history-api";

const addLabel = copy.records.stageHistory.add;

type OpenSheet = { kind: "add" } | { kind: "edit"; id: string };

export function StageHistorySection({ applicationId }: { applicationId: string }) {
  const history = useStageHistory(applicationId);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const now = useMinuteClock();
  const entries = history.data ?? [];
  const editing = sheet?.kind === "edit" ? entries.find((entry) => entry.id === sheet.id) : undefined;
  const close = (open: boolean) => !open && setSheet(null);
  const baseId = useId();
  const rowId = (entryId: string) => `${baseId}-${entryId}`;
  const addId = `${baseId}-add`;
  // Where focus goes once a deleted entry's row is gone: the row after it, else the section's "+".
  const afterDelete = useRef<{ deleted: string; next: string } | null>(null);

  useEffect(() => {
    const pending = afterDelete.current;
    if (!pending || entries.some((entry) => entry.id === pending.deleted)) return;
    afterDelete.current = null;
    document.getElementById(pending.next)?.focus();
  }, [entries]);

  function deleting(entryId: string) {
    const next = entries[entries.findIndex((entry) => entry.id === entryId) + 1];
    afterDelete.current = { deleted: entryId, next: next ? rowId(next.id) : addId };
  }

  return (
    // A card in the page, under the note: dated rows read in time order are the record's own story, not a field.
    <TitledCard
      title={copy.terms.stageHistory.title}
      control={<IconButton id={addId} label={addLabel} tooltip={copy.records.stageHistory.addTooltip} icon={PlusIcon} size="icon-sm" data-edge="end" onClick={() => setSheet({ kind: "add" })} />}
      flush={entries.length > 0}
    >
      <Loaded
        query={history}
        title={copy.common.loadError(copy.terms.stageHistory.title)}
        inline
        loading={<Skeleton role="status" aria-label={copy.common.loadingLabel} className="h-loading-row w-full" />}
      >
        {() => (
          <ul className="flex flex-col">
            {entries.map((entry, index) => (
              <EntryRow
                key={entry.id}
                id={rowId(entry.id)}
                entry={entry}
                nextEnteredAt={entries[index - 1]?.enteredAt}
                now={now}
                onEdit={() => setSheet({ kind: "edit", id: entry.id })}
              />
            ))}
          </ul>
        )}
      </Loaded>
      <ResponsiveDialog open={sheet?.kind === "add"} onOpenChange={close} title={copy.records.stageHistory.addTitle} description={copy.records.stageHistory.description}>
        <AddEntryView applicationId={applicationId} />
      </ResponsiveDialog>
      <ResponsiveDialog open={editing !== undefined} onOpenChange={close} title={copy.records.stageHistory.editTitle} description={copy.records.stageHistory.description} autoFocus={false}>
        {editing && (
          <EditEntryView
            applicationId={applicationId}
            entry={editing}
            currentStage={entries[0]?.stageId}
            isNewest={entries[0]?.id === editing.id}
            isOnlyEntry={entries.length === 1}
            onDelete={() => deleting(editing.id)}
          />
        )}
      </ResponsiveDialog>
    </TitledCard>
  );
}

// The newest entry's time in its Stage grows while the page stays open.
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function timeInStage(entry: StageHistoryEntry, nextEnteredAt: string | undefined, now: Date): string {
  const length = formatDuration(new Date(entry.enteredAt), nextEnteredAt ? new Date(nextEnteredAt) : now);
  return nextEnteredAt ? length : copy.records.stageHistory.soFar(length);
}

function useStageName(stageId: string): string | undefined {
  const options = useOptionList(useListDefinition(stageField.list));
  return options.data?.find((option) => option.id === stageId)?.name;
}

interface EntryRowProps {
  id: string;
  entry: StageHistoryEntry;
  nextEnteredAt: string | undefined;
  now: Date;
  onEdit: () => void;
}

function EntryRow({ id, entry, nextEnteredAt, now, onEdit }: EntryRowProps) {
  const name = useStageName(entry.stageId);
  const day = formatInstantDay(entry.enteredAt);
  const length = timeInStage(entry, nextEnteredAt, now);
  return (
    // Spans the card, ruled off from the next, as a card's rows do. Hover fills only where a pointer can hover, so a press
    // fills it too, the one sign on a phone that a tap landed.
    <li data-slot="card-row" className="flex min-h-linked-row-min min-w-0 border-b transition-colors last:border-b-0 hover:bg-row-hover has-[>button:active]:bg-muted">
      <button
        id={id}
        type="button"
        aria-label={copy.records.stageHistory.editEntry(name ?? stageField.label, day, length)}
        className="flex min-w-0 flex-1 items-center gap-linked-row px-card py-linked-row-y text-left"
        onClick={onEdit}
      >
        <span className="flex min-w-0 flex-auto flex-col">
          {/* A flex line, so the dot's inline box adds nothing to the line's height. */}
          <span className="flex min-w-0 text-row-title">
            <OptionCell field={stageField} value={entry.stageId} />
          </span>
          <span className="truncate text-caption text-muted-foreground">{day}</span>
        </span>
        <span className="max-w-linked-row-note shrink-0 truncate text-caption text-muted-foreground">{length}</span>
      </button>
    </li>
  );
}

const dateError = (enteredAt: string | null) => {
  const parsed = parseStageHistoryEntry({ enteredAt }, "update", new Date());
  return parsed.ok ? null : (parsed.errors.enteredAt ?? null);
};

// No Clear button: an entry always has a date.
function EnteredAtInput(props: Omit<ComponentProps<typeof DateTimeInput>, "name" | "max">) {
  return <DateTimeInput {...props} name={inputName("stage-history", "entered-at")} max={new Date().toISOString()} />;
}

function StageInput(props: { id: string; value: string | null; describedBy: string | undefined; onChange: (value: string) => void }) {
  const definition = useListDefinition(stageField.list);
  return (
    <OptionPicker
      definition={definition}
      id={props.id}
      label={stageHistoryLabels.stageId}
      placeholder={copy.records.stageHistory.stagePlaceholder}
      required
      pickOnly
      describedBy={props.describedBy}
      value={props.value}
      onChange={(next) => next && props.onChange(next)}
    />
  );
}

interface EntryRowsProps {
  ids: { stage: string; date: string };
  stage: ReactNode;
  date: ReactNode;
  errors?: FieldErrors;
  stageHint?: string;
}

// The one form of an entry, for adding one and for editing it in place.
function EntryRows({ ids, stage, date, errors = {}, stageHint }: EntryRowsProps) {
  const errorOf = (key: "stageId" | "enteredAt", id: string) =>
    errors[key] && (
      <ErrorText id={`${id}-error`} className="mt-label">
        {errors[key]}
      </ErrorText>
    );
  return (
    <>
      <SettingRow label={stageHistoryLabels.stageId} htmlFor={ids.stage} description={stageHint} error={errorOf("stageId", ids.stage)}>
        {stage}
      </SettingRow>
      {/* A date and time is wider than a narrow phone leaves beside its label, so there it goes under it, whole. */}
      <SettingRow label={stageHistoryLabels.enteredAt} htmlFor={ids.date} layout="wrap" error={errorOf("enteredAt", ids.date)}>
        {date}
      </SettingRow>
    </>
  );
}

function AddEntryView({ applicationId }: { applicationId: string }) {
  const add = useAddStageHistoryEntry(applicationId);
  const view = useDialogView();
  const formId = useId();
  const stageId = useId();
  const dateId = useId();
  // The browser's datetime box holds minutes, so "now" is floored to one, which also keeps a clock running a little
  // ahead of the server's from sending a time the api reads as future.
  const [now] = useState(() => fromLocalDateTime(localDateTime(new Date().toISOString())));
  const [stage, setStage] = useState<string | null>(null);
  const [enteredAt, setEnteredAt] = useState<string | null>(now);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  useDialogDraft(stage !== null || enteredAt !== now);

  function clearError(key: "stageId" | "enteredAt") {
    setErrors(({ [key]: _, ...rest }) => rest);
    setRefusal(null);
  }

  async function submit() {
    const parsed = parseStageHistoryEntry({ stageId: stage, enteredAt }, "create", new Date());
    if (!parsed.ok) return setErrors(parsed.errors);
    try {
      await add.mutateAsync(parsed.value);
      view.close();
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors && Object.keys(failure.errors).length > 0) setErrors(failure.errors);
      else setRefusal(failureMessage(failure, copy.records.stageHistory.addError));
    }
  }

  return (
    <DialogViewBody
      note={refusal && <ErrorText>{refusal}</ErrorText>}
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={add.isPending}>
            {add.isPending ? copy.records.stageHistory.adding : copy.common.add}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <EntryRows
          ids={{ stage: stageId, date: dateId }}
          errors={errors}
          stage={
            <StageInput
              id={stageId}
              value={stage}
              describedBy={errors.stageId ? `${stageId}-error` : undefined}
              onChange={(next) => {
                setStage(next);
                clearError("stageId");
              }}
            />
          }
          date={
            <EnteredAtInput
              id={dateId}
              value={enteredAt}
              invalid={Boolean(errors.enteredAt)}
              describedBy={errors.enteredAt ? `${dateId}-error` : undefined}
              onChange={(next) => {
                setEnteredAt(next);
                clearError("enteredAt");
              }}
            />
          }
        />
      </form>
    </DialogViewBody>
  );
}

interface EditEntryViewProps {
  applicationId: string;
  entry: StageHistoryEntry;
  currentStage: string | undefined;
  isNewest: boolean;
  isOnlyEntry: boolean;
  onDelete: () => void;
}

// Each value saves on its own, in place; its box stays drawn, so the form reads as the Add sheet's.
function EditEntryView({ applicationId, entry, currentStage, isNewest, isOnlyEntry, onDelete }: EditEntryViewProps) {
  const edit = useEditStageHistoryEntry(applicationId);
  const remove = useDeleteStageHistoryEntry(applicationId);
  const view = useDialogView();
  const stageId = `stage-history-${entry.id}-stage`;
  const dateId = `stage-history-${entry.id}-date`;
  const noteId = useId();

  async function save(patch: StageHistoryPatch) {
    await edit.mutateAsync({ id: entry.id, patch, stageBefore: currentStage });
    return null;
  }

  function deleteEntry() {
    if (isOnlyEntry) return;
    onDelete();
    remove.mutate(entry.id);
    view.close();
  }

  return (
    <DialogViewBody
      note={isOnlyEntry && <p id={noteId} className="text-caption text-muted-foreground">{copy.records.stageHistory.onlyEntry}</p>}
      footer={
        // Focusable while it can't act, so its note is reached with it.
        <Button
          type="button"
          variant="destructive"
          aria-disabled={isOnlyEntry || undefined}
          aria-describedby={isOnlyEntry ? noteId : undefined}
          className="aria-disabled:opacity-disabled"
          onClick={deleteEntry}
        >
          {copy.common.delete}
        </Button>
      }
    >
      <EntryRows
        ids={{ stage: stageId, date: dateId }}
        stageHint={isNewest ? copy.records.stageHistory.currentStage : undefined}
        stage={
          <InlineField id={stageId} value={entry.stageId} saveOn="change" boxed onSave={(next: string) => save({ stageId: next })}>
            {(field) => <StageInput id={field.id} value={field.value} describedBy={field.describedBy} onChange={field.onChange} />}
          </InlineField>
        }
        date={
          <InlineField<string | null>
            id={dateId}
            value={entry.enteredAt}
            boxed
            check={dateError}
            onSave={(next) => dateError(next) ?? save({ enteredAt: next ?? undefined })}
          >
            {(field) => <EnteredAtInput id={field.id} value={field.value} invalid={field.invalid} describedBy={field.describedBy} onChange={field.onChange} />}
          </InlineField>
        }
      />
    </DialogViewBody>
  );
}
