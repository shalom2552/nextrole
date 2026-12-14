import { copy, type HandGoal, type HandGoalPatch, handGoalNumber, maxGoalNameLength, parseGoalName, parseHandGoalPatch } from "@nextrole/shared";
import { useRef } from "react";
import { errorMessage } from "../api/client";
import { AddLineRow } from "../components/AddLineRow";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { Loaded } from "../components/LoadError";
import { inputName, nativeInput } from "../components/native-input";
import { RowDeleteButton } from "../components/RowDeleteButton";
import { RowGroup } from "../components/RowGroup";
import { SettingField } from "../components/SettingField";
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

export function HandGoalsGroup() {
  return (
    <RowGroup title={words.byYou} description={words.byYouDescription}>
      <HandGoalRows />
      <AddGoalRow />
    </RowGroup>
  );
}

function HandGoalRows() {
  const goals = useHandGoals();
  return (
    <Loaded query={goals} title={words.ownLoadError} loading={null} inline className="border-b px-card py-setting-row-y">
      {(rows) => rows.map((goal) => <HandGoalRow key={goal.id} goal={goal} />)}
    </Loaded>
  );
}

function HandGoalRow({ goal }: { goal: HandGoal }) {
  const update = useUpdateGoal();
  const remove = useDeleteGoal();
  const number = handGoalNumber(goal.name);
  const save = async (patch: HandGoalPatch) => {
    await update.mutateAsync({ id: goal.id, patch });
    return null;
  };
  const id = `goal-${goal.id}`;

  return (
    <SettingField
      id={`${id}-on`}
      label={goal.name}
      name={
        <InlineField id={`${id}-name`} value={goal.name} check={(name) => refusalOf({ name })} onSave={(name) => save({ name })} boxed={false} className="w-full">
          {(field) => (
            <LineInput
              id={field.id}
              {...nativeInput.text}
              name={inputName("goals", "name")}
              aria-label={words.name}
              maxLength={maxGoalNameLength}
              className="-ms-input-x text-setting-title"
              value={field.value}
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              onChange={(event) => field.onChange(event.target.value)}
            />
          )}
        </InlineField>
      }
      layout="inline-fixed"
      value={goal.on}
      saveOn="change"
      check={(on) => refusalOf({ on })}
      onSave={(on) => save({ on })}
      inert={isHeldGoal(goal)}
      before={<RowDeleteButton label={goal.name} onClick={() => remove.mutate(goal.id)} />}
      beside={
        goal.on ? (
          <InlineField id={`${id}-number`} value={goal.number} saveOn="commit" check={(value) => refusalOf({ name: goal.name, number: value })} onSave={(value) => save({ number: value })} boxed>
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
        ) : (
          <span aria-hidden>
            <span className="block w-input-digits-min" />
          </span>
        )
      }
    >
      {(field) => (
        <BooleanControl
          id={field.id}
          name={inputName("goals", "on")}
          label={goal.name}
          definition={onDefinition(goal.name)}
          value={field.value}
          invalid={field.invalid}
          describedBy={field.describedBy}
          onChange={field.onChange}
        />
      )}
    </SettingField>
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
