import { copy, customFieldKindLabels, type CustomFieldKind, type EntitySlug, type EntityType, isNewList, type ListChoice, maxCustomFieldLabelLength, maxListTitleLength, parseCustomFieldCreate, customFieldSettingLabels } from "@nextrole/shared";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, failureMessage } from "../api/client";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { type CustomFieldListing, useCreateCustomField } from "./api";
import { ChoiceField } from "./ChoiceField";
import { ListPicker } from "./ListPicker";
import { SwitchRow } from "../components/SwitchRow";
import { defaultTarget, kindChoices, LinksToRow } from "./KindFields";
import { ErrorText } from "../components/ErrorText";

interface NewFieldSheetProps {
  type: EntityType;
  open: boolean;
  onClose: () => void;
  onCreated: (field: CustomFieldListing) => void;
}

export function NewFieldSheet({ type, open, onClose, onCreated }: NewFieldSheetProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()} title={copy.fields.newField.title} description={copy.fields.newField.description}>
      <NewFieldView type={type} onCreated={onCreated} />
    </ResponsiveDialog>
  );
}

function NewFieldView({ type, onCreated }: Pick<NewFieldSheetProps, "type" | "onCreated">) {
  const create = useCreateCustomField(type);
  const view = useDialogView();
  const formId = useId();
  const nameId = useId();
  const nameError = useId();
  const typeId = useId();
  const listId = useId();
  const listNameId = useId();
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<CustomFieldKind>("text");
  // Select starts on a new list named after the field until a list is picked or the name is typed.
  const [picked, setPicked] = useState<ListChoice | null>(null);
  const [several, setSeveral] = useState(false);
  const [target, setTarget] = useState<EntitySlug>(defaultTarget(type));
  const list = picked ?? { new: label };
  useDialogDraft(label !== "");
  const [errors, setErrors] = useState<{ name?: string; list?: string; form?: string }>({});

  // The shared parser words the errors; taken names need the saved fields, so the api answers those.
  async function submit() {
    const draft = { label, showInTable: false, kind, ...(kind === "list" ? { list, several } : {}), ...(kind === "relation" ? { target, several } : {}) };
    const checked = parseCustomFieldCreate(type, [], draft);
    if (!checked.ok) {
      setErrors({ name: checked.errors.label, list: checked.errors.list, form: Object.entries(checked.errors).find(([key]) => key !== "label" && key !== "list")?.[1] });
      return;
    }
    try {
      const { data } = await create.mutateAsync(checked.value);
      view.close();
      onCreated(data);
    } catch (failure) {
      // A taken name is the name's own error; anything else says the add failed, then why.
      setErrors(failure instanceof ApiError && failure.status === 409 ? { name: failure.message } : { form: failureMessage(failure, copy.fields.newField.createError) });
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={create.isPending}>
            {create.isPending ? copy.fields.newField.creating : copy.fields.newField.create}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-label"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <RowGroup>
          <SettingRow label={customFieldSettingLabels.label} htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName(type.slug, "new-custom-field")}
              autoFocus
              maxLength={maxCustomFieldLabelLength}
              value={label}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? nameError : undefined}
              onChange={(event) => {
                setLabel(event.target.value);
                setErrors({});
              }}
            />
            {errors.name && (
              <ErrorText id={nameError} className="mt-label">{errors.name}</ErrorText>
            )}
          </SettingRow>
          <SettingRow label={customFieldSettingLabels.kind} htmlFor={typeId}>
            <ChoiceField<CustomFieldKind>
              id={typeId}
              label={customFieldSettingLabels.kind}
              value={kind}
              placeholder={customFieldKindLabels[kind]}
              choices={kindChoices}
              onSave={(next) => {
                setKind(next);
                setErrors({});
                return null;
              }}
            />
          </SettingRow>
          {kind === "list" && (
            <SettingRow label={customFieldSettingLabels.list} htmlFor={listId}>
              <ListPicker
                id={listId}
                value={list}
                fieldName={label}
                error={errors.list}
                onSave={(next) => {
                  setPicked(next);
                  setErrors({});
                  return null;
                }}
              />
            </SettingRow>
          )}
          {kind === "list" && isNewList(list) && (
            <SettingRow label={copy.fields.list.nameLabel} htmlFor={listNameId} grow>
              <LineInput
                id={listNameId}
                {...nativeInput.text}
                name={inputName(type.slug, "new-list-name")}
                maxLength={maxListTitleLength}
                value={list.new}
                onChange={(event) => {
                  setPicked({ new: event.target.value });
                  setErrors({});
                }}
              />
            </SettingRow>
          )}
          {kind === "relation" && (
            <LinksToRow
              value={target}
              onSave={(next) => {
                setTarget(next);
                return null;
              }}
            />
          )}
          {(kind === "list" || kind === "relation") && (
            <SwitchRow
              label={customFieldSettingLabels.several}
              description={copy.fields.settingDescriptions.several}
              value={several}
              onSave={async (next) => {
                setSeveral(next);
                return null;
              }}
            />
          )}
        </RowGroup>
        {errors.form && (
          <ErrorText>{errors.form}</ErrorText>
        )}
      </form>
    </DialogViewBody>
  );
}
