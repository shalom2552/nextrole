import { type EntityType, type EntityValues, emptyEntityValues, parseEntityValues } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Check, type LucideIcon, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useResolvedType } from "../custom-fields/api";
import { useCreateEntity } from "./api";
import { EntityRecordView } from "./EntityDetailPage";
import type { SaveField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listPath, newLabel, recordPath } from "./paths";
import { errorMessage } from "../api/client";

export function EntityNewPage({ type: builtIn, icon }: { type: EntityType; icon: LucideIcon }) {
  const type = useResolvedType(builtIn);
  const empty = useMemo(() => emptyEntityValues(type), [type]);
  const draft = useEntityDraft(type, empty);
  const create = useCreateEntity(type);
  const navigate = useNavigate();

  const editField: SaveField = async (field, value) => {
    const parsed = parseEntityValues(type, { [field.key]: value }, "update");
    if (!parsed.ok) return parsed.errors[field.key] ?? parsed.message;
    draft.edit(field.key, value);
    return null;
  };

  async function save() {
    const payload = draft.check(draft.shown);
    if (!payload) return;
    let id: string;
    try {
      id = (await create.mutateAsync(payload)).data.id;
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't create it."));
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
      values={draft.shown}
      errors={draft.errors}
      namePlaceholder={newLabel(type)}
      actions={[
        { label: "Save", icon: Check, primary: true, disabled: create.isPending, onClick: save },
        { label: "Cancel", icon: X, onClick: () => navigate({ to: listPath(type) }) },
      ]}
      onSave={editField}
    >
      <UnsavedChangesGuard when={draft.dirty} />
    </EntityRecordView>
  );
}

function useEntityDraft(type: EntityType, values: EntityValues) {
  const [edits, setEdits] = useState<EntityValues>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const shown = Object.fromEntries(type.fields.map((field) => [field.key, Object.hasOwn(edits, field.key) ? edits[field.key] : values[field.key]]));
  const dirty = type.fields.some((field) => Object.hasOwn(edits, field.key) && !webKindPart(field).equals(edits[field.key], values[field.key]));

  return {
    shown,
    dirty,
    errors,
    edit(key: string, value: unknown) {
      setEdits((current) => ({ ...current, [key]: value }));
      setErrors(({ [key]: _, ...rest }) => rest);
    },
    check(payload: EntityValues): EntityValues | null {
      const parsed = parseEntityValues(type, payload, "create");
      if (parsed.ok) return payload;
      setErrors(parsed.errors);
      return null;
    },
  };
}
