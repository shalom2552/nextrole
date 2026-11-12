import { type EntityRecord, type EntityType, entityTitle, type FieldDefinition } from "@jobtracker/shared";
import { useParams } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Page } from "../components/Page";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntity } from "./api";
import { EntityInlineField, useSaveEntityField } from "./EntityInlineField";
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

// Every value is edited in place and saves on its own; there is no edit mode. Each field sits where its type's
// `recordPage` places it. Delete waits in the page bar's more menu.
function RecordPage({ type, icon, record }: { type: EntityType; icon: LucideIcon; record: EntityRecord }) {
  const remove = useDeleteEntityAction(type, record);
  const save = useSaveEntityField(type, record.id);
  const idPrefix = useId();
  const { name, facts, notes, card } = recordPageFields(type);

  const inline = (field: FieldDefinition, placeholder?: string) => (
    <EntityInlineField
      id={`${idPrefix}-${field.key}`}
      field={field}
      value={record.values[field.key]}
      placeholder={placeholder}
      onSave={save}
    />
  );
  const fact = (field: FieldDefinition) => (
    <RecordFact key={field.key} label={field.label} htmlFor={`${idPrefix}-${field.key}`}>
      {inline(field, field.label)}
    </RecordFact>
  );

  return (
    <Page title={entityTitle(type, record.values)} layout="record" parent={listParent(type)} actions={[{ ...remove.action, inMenu: true }]}>
      <RecordLayout icon={icon} name={fact(name)} facts={facts.length > 0 ? facts.map(fact) : undefined} notes={notes && inline(notes, notes.label)}>
        {card.length > 0 && (
          <TitledCard title="Details" level={2}>
            <RecordProperties>
              {card.map((field) => {
                const { placeholder = "Empty", wide } = webKindPart(field);
                return (
                  <RecordProperty key={field.key} label={field.label} htmlFor={`${idPrefix}-${field.key}`} wide={wide}>
                    {inline(field, placeholder)}
                  </RecordProperty>
                );
              })}
            </RecordProperties>
          </TitledCard>
        )}
      </RecordLayout>
      {remove.confirm}
    </Page>
  );
}
