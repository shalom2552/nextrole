import { type EntityType, type EntityValues, emptyEntityValues, parseEntityValues } from "@jobtracker/shared";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Check, type LucideIcon, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useResolvedType } from "../custom-fields/api";
import { useCreateEntity } from "./api";
import { EntityRecordView } from "./EntityDetailPage";
import { useEntityDraft } from "./EntityFields";
import type { SaveField } from "./EntityInlineField";
import { listPath, newLabel, recordPath } from "./paths";
import { errorMessage } from "../api/client";

export function EntityNewPage({ type: builtIn, icon }: { type: EntityType; icon: LucideIcon }) {
  const type = useResolvedType(builtIn);
  const carried = useLocation({ select: (location) => location.state.entityDraft });
  const [initialEdits] = useState<EntityValues>(() => carried ?? {});
  const empty = useMemo(() => emptyEntityValues(type), [type]);
  const draft = useEntityDraft(type, type.fields, empty, initialEdits);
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
