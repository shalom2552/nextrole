import { type EntityRecord, type EntityType, type EntityValues, entityTitle, type FieldDefinition } from "@jobtracker/shared";
import { useParams } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Action } from "../components/Actions";
import { Page } from "../components/Page";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "../components/RecordLayout";
import { useEntity } from "./api";
import { EntityInlineField, type SaveField, useSaveEntityField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listParent } from "./paths";
import { recordPageFields } from "./record-page";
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

// Every value is edited in place and saves on its own; there is no edit mode. Delete waits in the header's more menu.
function RecordPage({ type, icon, record }: { type: EntityType; icon: LucideIcon; record: EntityRecord }) {
  const remove = useDeleteEntityAction(type, record);
  const save = useSaveEntityField(type, record.id);

  return (
    <EntityRecordView
      type={type}
      icon={icon}
      title={entityTitle(type, record.values)}
      values={record.values}
      actions={[{ ...remove.action, inMenu: true }]}
      onSave={save}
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
  children?: ReactNode;
}

// A record's page, saved or a draft: each field sits where its type's `recordPage` places it.
export function EntityRecordView({ type, icon, title, values, actions, onSave, errors = {}, namePlaceholder, children }: EntityRecordViewProps) {
  const idPrefix = useId();
  const { name, facts, notes, card } = recordPageFields(type);

  const inline = (field: FieldDefinition, placeholder?: string) => (
    <EntityInlineField
      type={type}
      id={`${idPrefix}-${field.key}`}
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
        notes={notes && inline(notes, notes.label)}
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
