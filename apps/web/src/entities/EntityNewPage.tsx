import { type EntityType, type EntityValues, emptyEntityValues } from "@jobtracker/shared";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Page } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useCreateEntity } from "./api";
import { EntityFormCard } from "./EntityFormCard";
import { listParent, listPath } from "./paths";

// A new record with every field. Save creates it and returns to the list; Cancel leaves, asking first when edited.
export function EntityNewPage({ type }: { type: EntityType }) {
  const carried = useLocation({ select: (location) => location.state.entityDraft });
  const [initialEdits] = useState<EntityValues>(() => carried ?? {});
  const [empty] = useState(() => emptyEntityValues(type));
  const create = useCreateEntity(type);
  const navigate = useNavigate();
  const [dirty, setDirty] = useState(false);

  return (
    <Page title={`New ${type.labels.singular}`} layout="record" parent={listParent(type)}>
      <EntityFormCard
        type={type}
        mode="create"
        values={empty}
        initialEdits={initialEdits}
        onDirtyChange={setDirty}
        onCancel={() => navigate({ to: listPath(type) })}
        onSave={async (values) => {
          await create.mutateAsync(values);
          // The edits are saved, so the unsaved-changes guard has nothing to protect.
          await navigate({ to: listPath(type), ignoreBlocker: true });
        }}
      />
      <UnsavedChangesGuard when={dirty} />
    </Page>
  );
}
