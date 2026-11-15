import { type EntityRecord, type EntityType, type EntityValues, entityTitle, type FieldDefinition } from "@jobtracker/shared";
import { Link, useParams } from "@tanstack/react-router";
import { FileQuestionIcon, type LucideIcon, SlidersHorizontalIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Action } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "../components/RecordLayout";
import { ApiError } from "../api/client";
import { MentionedInCard } from "../mentions/MentionedInCard";
import { fieldsPagePath } from "../option-lists/usage";
import { useResolvedType } from "../custom-fields/api";
import { useEntity } from "./api";
import { EntityInlineField, type SaveField, useSaveEntityField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listParent } from "./paths";
import { recordPageFields } from "./record-page";
import { useDeleteEntityAction } from "./use-delete-entity-action";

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
  const singular = type.labels.singular.toLowerCase();
  if (isNotFound(error)) {
    return (
      <EmptyState icon={FileQuestionIcon} title={`${type.labels.singular} not found`}>
        <Button variant="outline" size="sm" asChild>
          <Link to={listParent(type).to}>Back to {type.labels.plural.toLowerCase()}</Link>
        </Button>
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={TriangleAlertIcon} title={`Couldn't load ${singular}`} description={error.message}>
      <Button variant="outline" size="sm" onClick={retry}>
        Retry
      </Button>
    </EmptyState>
  );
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
      actions={[{ label: "Edit fields", icon: SlidersHorizontalIcon, to: fieldsPagePath(type.slug), inMenu: true }, { ...remove.action, inMenu: true }]}
      onSave={save}
      recordId={record.id}
      relatedRecords={record.related}
      related={
        <>
          {related?.(record)}
          <MentionedInCard id={record.id} />
        </>
      }
    >
      {remove.confirm}
    </EntityRecordView>
  );
}

interface EntityRecordViewProps {
  type: EntityType;
  icon: LucideIcon;
  title: string;
  values: EntityValues;
  actions: readonly Action[];
  onSave: SaveField;
  errors?: Partial<Record<string, string>>;
  namePlaceholder?: string;
  related?: ReactNode;
  recordId?: string;
  relatedRecords?: EntityRecord["related"];
  children?: ReactNode;
}

export function EntityRecordView({ type, icon, title, values, actions, onSave, errors = {}, namePlaceholder, related, recordId, relatedRecords, children }: EntityRecordViewProps) {
  const idPrefix = useId();
  const { name, facts, notes, card } = recordPageFields(type);

  const inline = (field: FieldDefinition, placeholder?: string) => (
    <EntityInlineField
      type={type}
      id={`${idPrefix}-${field.key}`}
      recordId={recordId}
      related={relatedRecords}
      field={field}
      value={values[field.key]}
      placeholder={placeholder}
      error={errors[field.key]}
      onSave={onSave}
    />
  );
  const fact = (field: FieldDefinition, placeholder = webKindPart(field).placeholder ?? field.label) => (
    <RecordFact key={field.key} label={field.label} htmlFor={`${idPrefix}-${field.key}`} typed={webKindPart(field).saveOn === "commit"}>
      {inline(field, placeholder)}
    </RecordFact>
  );

  return (
    <Page title={title} layout="record" parent={listParent(type)}>
      <RecordLayout
        icon={icon}
        name={fact(name, namePlaceholder)}
        facts={facts.length > 0 ? facts.map((field) => fact(field)) : undefined}
        actions={actions}
        notes={notes && inline(notes, notes.placeholder ?? notes.label)}
        related={related}
      >
        {card.length > 0 && (
          <RecordProperties title="Details">
            {card.map((field) => {
              const { placeholder = "Empty", wide } = webKindPart(field);
              return (
                <RecordProperty key={field.key} label={field.label} htmlFor={`${idPrefix}-${field.key}`} wide={wide}>
                  {inline(field, placeholder)}
                </RecordProperty>
              );
            })}
          </RecordProperties>
        )}
      </RecordLayout>
      {children}
    </Page>
  );
}
