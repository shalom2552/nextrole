import { type EntityRecord, type EntityType, type EntityValues, entityTitle, type FieldDefinition } from "@jobtracker/shared";
import { Link, useParams } from "@tanstack/react-router";
import { FileQuestionIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Action } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "../components/RecordLayout";
import { ApiError } from "../api/client";
import { MentionedInSection } from "../mentions/MentionedInSection";
import { fieldsPagePath } from "../option-lists/paths";
import { useResolvedType } from "../custom-fields/api";
import { useEntity } from "./api";
import { EntityInlineField, type SaveField, useSaveEntityField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listParent } from "./paths";
import { recordPageFields } from "./record-page";
import { useDeleteEntityAction } from "./use-delete-entity-action";
import { LoadError } from "../components/LoadError";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";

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
      <EmptyState icon={FileQuestionIcon} title={`${type.labels.singular} not found`}>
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

interface EntityRecordViewProps {
  type: EntityType;
  icon: LucideIcon;
  title: string;
  values: EntityValues;
  actions: readonly Action[];
  fieldsPath?: string;
  onSave: SaveField;
  errors?: Partial<Record<string, string>>;
  namePlaceholder?: string;
  related?: ReactNode;
  recordId?: string;
  relatedRecords?: EntityRecord["related"];
  idPrefix?: string;
  // A draft record's own unsaved state; without it the record is saved, and leaving saves any value still being typed.
  draftDirty?: boolean;
  children?: ReactNode;
}

export const fieldControlId = (idPrefix: string, field: FieldDefinition) => `${idPrefix}-${field.key}`;

export function EntityRecordView({
  type,
  icon,
  title,
  values,
  actions,
  fieldsPath,
  onSave,
  errors = {},
  namePlaceholder,
  related,
  recordId,
  relatedRecords,
  idPrefix: givenPrefix,
  draftDirty,
  children,
}: EntityRecordViewProps) {
  const ownPrefix = useId();
  const idPrefix = givenPrefix ?? ownPrefix;
  const { name, facts, notes, card } = recordPageFields(type);

  const inline = (field: FieldDefinition, placeholder?: string) => (
    <EntityInlineField
      type={type}
      id={fieldControlId(idPrefix, field)}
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
    <RecordFact key={field.key} label={field.label} htmlFor={fieldControlId(idPrefix, field)} typed={webKindPart(field).saveOn === "commit"}>
      {inline(field, placeholder)}
    </RecordFact>
  );

  const details = (card.length > 0 || fieldsPath !== undefined) && (
    <RecordProperties title="Details" fieldsPath={fieldsPath}>
      {card.map((field) => {
        const { placeholder = "Empty", wide } = webKindPart(field);
        return (
          <RecordProperty key={field.key} label={field.label} htmlFor={fieldControlId(idPrefix, field)} wide={wide}>
            {inline(field, placeholder)}
          </RecordProperty>
        );
      })}
    </RecordProperties>
  );

  return (
    <UnsavedChangesGuard when={draftDirty} saveOnLeave={draftDirty === undefined}>
      <Page
        title={title}
        layout="record"
        parent={listParent(type)}
        panel={
          (details || related) && (
            <>
              {details}
              {related}
            </>
          )
        }
      >
        <RecordLayout
          icon={icon}
          name={fact(name, namePlaceholder)}
          facts={facts.length > 0 ? facts.map((field) => fact(field)) : undefined}
          actions={actions}
          notes={notes && inline(notes, notes.placeholder ?? notes.label)}
        />
        {children}
      </Page>
    </UnsavedChangesGuard>
  );
}
