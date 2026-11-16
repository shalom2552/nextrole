import { type EntityRecord, type EntityType, entityTitle } from "@jobtracker/shared";
import { Link, useParams } from "@tanstack/react-router";
import { FileQuestionIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";
import { ApiError } from "../api/client";
import { MentionedInSection } from "../mentions/MentionedInSection";
import { fieldsPagePath } from "../option-lists/paths";
import { useResolvedType } from "../custom-fields/api";
import { useEntity } from "./api";
import { useSaveEntityField } from "./EntityInlineField";
import { EntityRecordView } from "./EntityRecordView";
import { listParent } from "./paths";
import { useDeleteEntityAction } from "./use-delete-entity-action";
import { LoadError } from "../components/LoadError";

export type Related = (record: EntityRecord) => ReactNode;

export function EntityDetailPage({ type: builtIn, icon, related }: { type: EntityType; icon: LucideIcon; related?: Related }) {
  const type = useResolvedType(builtIn);
  const { id } = useParams({ strict: false }) as { id: string };
  const entity = useEntity(type, id);
  const record = entity.data;

  if (!record) {
    const documentTitle = entity.isError ? missingTitle(type, entity.error) : type.labels.plural;
    return (
      <Page title={type.labels.singular} documentTitle={documentTitle} layout="record" parent={listParent(type)}>
        {entity.isError ? <RecordMissing type={type} error={entity.error} retry={() => void entity.refetch()} /> : <Skeleton className="h-loading-record w-full" />}
      </Page>
    );
  }

  return <RecordPage key={record.id} type={type} icon={icon} record={record} related={related} />;
}

const isNotFound = (error: Error) => error instanceof ApiError && error.status === 404;

function missingTitle(type: EntityType, error: Error) {
  return isNotFound(error) ? `${type.labels.singular} not found` : `Couldn't load ${type.labels.singular.toLowerCase()}`;
}

function RecordMissing({ type, error, retry }: { type: EntityType; error: Error; retry: () => void }) {
  if (isNotFound(error)) {
    return (
      <EmptyState icon={FileQuestionIcon} title={`${type.labels.singular} not found`} description="It may have been deleted, or the link is wrong.">
        <Button variant="outline" size="sm" asChild>
          <Link to={listParent(type).to}>Back to {type.labels.plural.toLowerCase()}</Link>
        </Button>
      </EmptyState>
    );
  }
  return <LoadError title={`Couldn't load ${type.labels.singular.toLowerCase()}`} error={error} onRetry={retry} />;
}

function RecordPage({ type, icon, record, related }: { type: EntityType; icon: LucideIcon; record: EntityRecord; related?: Related }) {
  const remove = useDeleteEntityAction(type, record);
  const save = useSaveEntityField(type, record.id);

  return (
    <EntityRecordView
      type={type}
      icon={icon}
      title={entityTitle(type, record.values)}
      values={record.values}
      actions={[{ ...remove.action, inMenu: true }]}
      fieldsPath={fieldsPagePath(type.slug)}
      onSave={save}
      recordId={record.id}
      relatedRecords={record.related}
      related={
        <>
          {related?.(record)}
          <MentionedInSection id={record.id} />
        </>
      }
    >
      {remove.confirm}
    </EntityRecordView>
  );
}
