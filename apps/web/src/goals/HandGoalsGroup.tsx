import { copy, type HandGoal, type HandGoalPatch, handGoalNumber, maxGoalNameLength, parseGoalName, parseHandGoalPatch } from "@nextrole/shared";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "../api/client";
import { MoreMenu } from "../components/Actions";
import { AddLineRow } from "../components/AddLineRow";
import { ErrorText } from "../components/ErrorText";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { Loaded } from "../components/LoadError";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingField } from "../components/SettingField";
import { SettingRow } from "../components/SettingRow";
import { useAddLine } from "../components/use-add-line";
import { BooleanControl } from "../settings/controls/BooleanControl";
import { IntegerControl } from "../settings/controls/IntegerControl";
import { isHeldGoal, useCreateGoal, useDeleteGoal, useHandGoals, useUpdateGoal } from "./api";

const words = copy.goals;

const onDefinition = (name: string) => ({ kind: "boolean" as const, label: name, default: true });

const refusalOf = (patch: HandGoalPatch) => {
  const parsed = parseHandGoalPatch(patch);
  return parsed.ok ? null : parsed.message;
};

type Below = (goal: HandGoal) => ReactNode;

export function HandGoalsGroup({ below }: { below: Below }) {
  return (
    <RowGroup title={words.byYou} description={words.byYouDescription}>
      <HandGoalRows below={below} />
      <AddGoalRow />
    </RowGroup>
  );
}

function HandGoalRows({ below }: { below: Below }) {
  const goals = useHandGoals();
  return (
    <Loaded query={goals} title={words.ownLoadError} loading={null} inline className="border-b px-card py-setting-row-y">
      {(rows) => rows.map((goal) => <HandGoalRow key={goal.id} goal={goal} below={below(goal)} />)}
    </Loaded>
  );
}

function HandGoalRow({ goal, below }: { goal: HandGoal; below: ReactNode }) {
  const update = useUpdateGoal();
  const remove = useDeleteGoal();
  const [renaming, setRenaming] = useState(false);
  const number = handGoalNumber(goal.name);
  const save = async (patch: HandGoalPatch) => {
    await update.mutateAsync({ id: goal.id, patch });
    return null;
  };
  const id = `goal-${goal.id}`;

  return (
    <>
      <SettingField
        id={`${id}-on`}
        label={goal.name}
        layout="inline-fixed"
        value={goal.on}
        saveOn="change"
        check={(on) => refusalOf({ on })}
        onSave={(on) => save({ on })}
        inert={isHeldGoal(goal)}
        beside={
          goal.on && (
            <InlineField id={`${id}-number`} value={goal.number} saveOn="commit" check={(value) => refusalOf({ number: value })} onSave={(value) => save({ number: value })} boxed>
              {(field) => (
                <IntegerControl
                  id={field.id}
                  name={inputName("goals", "number")}
                  label={number.label}
                  definition={number}
                  value={field.value}
                  invalid={field.invalid}
                  describedBy={field.describedBy}
                  onChange={field.onChange}
                />
              )}
            </InlineField>
          )
        }
        after={
          <MoreMenu
            look="ghost"
            label={words.actions(goal.name)}
            actions={[
              { label: words.rename, icon: PencilIcon, onClick: () => setRenaming(true) },
              { label: copy.common.delete, icon: Trash2Icon, variant: "destructive", onClick: () => remove.mutate(goal.id) },
            ]}
          />
        }
        below={below}
      >
        {(field) => (
          <BooleanControl
            id={field.id}
            name={inputName("goals", "on")}
            definition={onDefinition(goal.name)}
            value={field.value}
            invalid={field.invalid}
            describedBy={field.describedBy}
            onChange={field.onChange}
          />
        )}
      </SettingField>
      <ResponsiveDialog open={renaming} onOpenChange={setRenaming} title={words.renameTitle}>
        <RenameView goal={goal} />
      </ResponsiveDialog>
    </>
  );
}

function RenameView({ goal }: { goal: HandGoal }) {
  const update = useUpdateGoal();
  const view = useDialogView();
  const formId = useId();
  const nameId = useId();
  const errorId = useId();
  const [name, setName] = useState(goal.name);
  const [error, setError] = useState<string | null>(null);
  useDialogDraft(name !== goal.name);

  async function submit() {
    const checked = parseGoalName(name);
    if (!checked.ok) return setError(checked.message);
    if (checked.value !== goal.name) {
      try {
        await update.mutateAsync({ id: goal.id, patch: { name: checked.value } });
      } catch (failure) {
        return setError(errorMessage(failure, words.renameError));
      }
    }
    view.close();
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={update.isPending}>
            {copy.common.save}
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
        <RowGroup>
          <SettingRow label={words.name} htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName("goals", "name")}
              autoFocus
              maxLength={maxGoalNameLength}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            {error && (
              <ErrorText id={errorId} className="mt-label">
                {error}
              </ErrorText>
            )}
          </SettingRow>
        </RowGroup>
      </form>
    </DialogViewBody>
  );
}

function AddGoalRow() {
  const create = useCreateGoal();
  const added = useRef(0);
  const line = useAddLine(async (typed) => {
    const checked = parseGoalName(typed);
    if (!checked.ok) return checked.message;
    added.current += 1;
    try {
      await create.add(checked.value, added.current);
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  });
  return <AddLineRow line={line} label={words.add} name={inputName("goals", "add")} slot="add-goal" inCard input={{ maxLength: maxGoalNameLength }} />;
}
