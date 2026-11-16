import { type EntityType, type EntityValues, emptyEntityValues, type FieldErrors, parseEntityValues, type ResolvedEntityType } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Check, type LucideIcon, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { useResolvedType } from "../custom-fields/api";
import { useCreateEntity } from "./api";
import { EntityRecordSkeleton, EntityRecordView, fieldControlId } from "./EntityRecordView";
import { checkEntityField, type SaveField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listParent, listPath, newLabel, recordPath } from "./paths";
import { recordPageFields } from "./record-page";
import { ApiError } from "../api/client";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { showErrorToast } from "../undo/undo";

// The form waits for the type's custom fields, so none (a required one least of all) is missing from it.
export function EntityNewPage({ type: builtIn, icon }: { type: EntityType; icon: LucideIcon }) {
  const { type, fields } = useResolvedType(builtIn);
  const failure = loadFailure(fields);
  if (failure) {
    return (
      <Page title={newLabel(type)} layout="record" parent={listParent(type)}>
        <LoadError title={`Couldn't load ${type.labels.singular.toLowerCase()} fields`} error={failure} onRetry={() => void fields.refetch()} />
      </Page>
    );
  }
  if (!fields.data) return <EntityRecordSkeleton type={type} icon={icon} />;
  return <NewRecordForm type={type} icon={icon} />;
}

function NewRecordForm({ type, icon }: { type: ResolvedEntityType; icon: LucideIcon }) {
  const empty = useMemo(() => emptyEntityValues(type), [type]);
  const draft = useEntityDraft(type, empty);
  const create = useCreateEntity(type);
  const navigate = useNavigate();
  const idPrefix = useId();
  const nameId = fieldControlId(idPrefix, recordPageFields(type).name);

  // Naming the record is the task here, so the name takes focus (and a phone's keyboard) as the page opens.
  useEffect(() => document.getElementById(nameId)?.focus(), [nameId]);

  // Focus goes to the first field Save refused, so the keyboard and a screen reader land on the reason.
  function refuse(errors: FieldErrors) {
    draft.refuse(errors);
    const first = type.fields.find((field) => errors[field.key]);
    if (first) document.getElementById(fieldControlId(idPrefix, first))?.focus();
  }

  // An invalid value stays in the draft with its error, so the field shows what was typed and Save refuses it.
  const editField: SaveField = async (field, value) => {
    const refusal = checkEntityField(type, field, value);
    draft.edit(field.key, value, refusal);
    return refusal;
  };

  async function save() {
    const parsed = parseEntityValues(type, draft.shown, "create");
    if (!parsed.ok) return refuse(parsed.errors);
    const payload = draft.shown;
    let id: string;
    try {
      id = (await create.mutateAsync(payload)).data.id;
    } catch (error) {
      // Every typed value stays; the api's reasons go to their fields when it gives them.
      if (error instanceof ApiError && error.errors && Object.keys(error.errors).length > 0) refuse(error.errors);
      else showErrorToast(error, "Couldn't create it.");
      return;
    }
    // The draft is saved, so the unsaved-changes guard has nothing to protect.
    await navigate({ to: recordPath(type, id), ignoreBlocker: true });
  }

  return (
    <EntityRecordView
      type={type}
      icon={icon}
      title={newLabel(type)}
      idPrefix={idPrefix}
      draftDirty={draft.dirty}
      values={draft.shown}
      errors={draft.errors}
      namePlaceholder={newLabel(type)}
      actions={[
        { label: "Save", icon: Check, primary: true, disabled: create.isPending, onClick: save },
        { label: "Cancel", icon: X, onClick: () => navigate({ to: listPath(type) }) },
      ]}
      onSave={editField}
    />
  );
}

function useEntityDraft(type: EntityType, values: EntityValues) {
  const [edits, setEdits] = useState<EntityValues>({});
  const [errors, setErrors] = useState<FieldErrors>({});

  const shown = Object.fromEntries(type.fields.map((field) => [field.key, Object.hasOwn(edits, field.key) ? edits[field.key] : values[field.key]]));
  const dirty = type.fields.some((field) => Object.hasOwn(edits, field.key) && !webKindPart(field).equals(edits[field.key], values[field.key]));

  return {
    shown,
    dirty,
    errors,
    edit(key: string, value: unknown, error: string | null) {
      setEdits((current) => ({ ...current, [key]: value }));
      setErrors(({ [key]: _, ...rest }) => (error ? { ...rest, [key]: error } : rest));
    },
    refuse: setErrors,
  };
}
