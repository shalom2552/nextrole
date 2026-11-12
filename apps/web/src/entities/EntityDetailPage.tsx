import { type EntityRecord, type EntityType, entityTitle } from "@jobtracker/shared";
import { useParams } from "@tanstack/react-router";
import { EyeIcon, type LucideIcon, PencilIcon } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Action } from "../components/Actions";
import { DiscardChangesDialog } from "../components/DiscardChangesDialog";
import { Page } from "../components/Page";
import { RecordHeader } from "../components/RecordHeader";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useEntity, useUpdateEntity } from "./api";
import { EntityDetailsCard } from "./EntityDetailsCard";
import { EntityFormCard } from "./EntityFormCard";
import { listParent } from "./paths";
import { useDeleteEntityAction } from "./use-delete-entity-action";

export function EntityDetailPage({ type, icon }: { type: EntityType; icon: LucideIcon }) {
  const { id } = useParams({ strict: false }) as { id: string };
  const entity = useEntity(type, id);
  const record = entity.data;

  if (!record) {
    return (
      <Page title={type.labels.singular} layout="record" parent={listParent(type)}>
        {entity.isError ? <p className="text-muted-foreground">{entity.error.message}</p> : <Skeleton className="h-loading-record w-full" />}
      </Page>
    );
  }

  return <RecordPage key={record.id} type={type} icon={icon} record={record} />;
}

// Opens read only, under its header; Edit turns the Details card into the form until Save, Cancel or View. The record's actions sit on that card.
function RecordPage({ type, icon, record }: { type: EntityType; icon: LucideIcon; record: EntityRecord }) {
  const update = useUpdateEntity(type);
  const remove = useDeleteEntityAction(type, record);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmingView, setConfirmingView] = useState(false);

  const edit: Action = { label: "Edit", icon: PencilIcon, onClick: () => setEditing(true) };
  const view: Action = { label: "View", icon: EyeIcon, onClick: () => (dirty ? setConfirmingView(true) : setEditing(false)) };

  const title = entityTitle(type, record.values);

  return (
    <Page title={title} layout="record" parent={listParent(type)}>
      <RecordHeader icon={icon} title={title} />
      {editing ? (
        <EntityFormCard
          type={type}
          mode="update"
          values={record.values}
          actions={[view, remove.action]}
          onDirtyChange={setDirty}
          onCancel={() => setEditing(false)}
          onSave={async (values) => {
            await update.mutateAsync({ id: record.id, values });
            setEditing(false);
          }}
        />
      ) : (
        <EntityDetailsCard type={type} values={record.values} actions={[edit, remove.action]} />
      )}
      {remove.confirm}
      <DiscardChangesDialog
        open={confirmingView}
        onKeepEditing={() => setConfirmingView(false)}
        onDiscard={() => {
          setConfirmingView(false);
          setEditing(false);
        }}
      />
      <UnsavedChangesGuard when={editing && dirty} />
    </Page>
  );
}
