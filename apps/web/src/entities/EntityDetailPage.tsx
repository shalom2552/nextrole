import { type EntityType, entityTitle } from "@jobtracker/shared";
import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Page } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useEntity, useUpdateEntity } from "./api";
import { DeleteEntityButton } from "./DeleteEntityButton";
import { EntityFormCard } from "./EntityFormCard";

export function EntityDetailPage({ type }: { type: EntityType }) {
  const { id } = useParams({ strict: false }) as { id: string };
  const entity = useEntity(type, id);
  const update = useUpdateEntity(type);
  const [dirty, setDirty] = useState(false);
  const record = entity.data;

  if (!record) {
    return (
      <Page title={type.labels.singular}>
        {entity.isError ? <p className="text-muted-foreground">{entity.error.message}</p> : <Skeleton className="h-80 w-full" />}
      </Page>
    );
  }

  return (
    <Page title={entityTitle(type, record.values)} actions={<DeleteEntityButton type={type} record={record} />}>
      <EntityFormCard
        key={record.id}
        type={type}
        mode="update"
        values={record.values}
        onDirtyChange={setDirty}
        onSave={(values) => update.mutateAsync({ id: record.id, values })}
      />
      <UnsavedChangesGuard when={dirty} />
    </Page>
  );
}
