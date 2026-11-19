import { copy, type EntityRecord, type EntityType, type EntityValues, type FieldDefinition } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { richTextSize } from "../components/rich-text/RichTextFrame";
import { type Action, MoreMenu } from "../components/Actions";
import { Page } from "../components/Page";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "../components/RecordLayout";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { EntityInlineField, type SaveField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { initials, showsInitials } from "./look";
import { listParent } from "./paths";
import { recordPageFields } from "./record-page";

interface EntityRecordViewProps {
  type: EntityType;
  icon: LucideIcon;
  title: string;
  documentTitle?: readonly string[];
  values: EntityValues;
  menu?: readonly Action[];
  fieldsPath?: string;
  onSave: SaveField;
  errors?: Partial<Record<string, string>>;
  namePlaceholder?: string;
  related?: ReactNode;
  headerAction?: ReactNode;
  recordId?: string;
  // True once the record was read from the server since its page opened.
  current?: boolean;
  relatedRecords?: EntityRecord["related"];
  idPrefix?: string;
  // Set on a draft record (the New page), whose values are kept until Save, so leaving with any of them asks first.
  // A saved record has none: each value saves alone, and the shell's guard saves one still being typed on leaving.
  draftDirty?: boolean;
  children?: ReactNode;
}

export const fieldControlId = (idPrefix: string, field: FieldDefinition) => `${idPrefix}-${field.key}`;

const unknownRows = ["a", "b", "c", "d", "e"];

// The record page's own shape while its record loads: the type's icon, its Details labels and bars where values go, and
// a saved record's menu, the type's action and a card where its cards go, so little moves when the record lands.
export function EntityRecordSkeleton({ type, icon, menu = false, action = false, cards = false }: { type: EntityType; icon: LucideIcon; menu?: boolean; action?: boolean; cards?: boolean }) {
  const { facts, notes, card } = recordPageFields(type);
  return (
    <Page
      title={type.labels.title.one}
      documentTitle={[type.labels.title.many]}
      layout="record"
      parent={listParent(type)}
      panel={
        // Before its custom fields load a type may have none to label yet, so bars stand in for a few.
        <RecordProperties title={copy.records.page.detailsTitle}>
          {card.length > 0
            ? card.map((field) => (
                <RecordProperty key={field.key} label={field.label} wide={webKindPart(field).wide}>
                  <Skeleton className="h-loading-line w-loading-value" />
                </RecordProperty>
              ))
            : unknownRows.map((key) => (
                <RecordProperty key={key} label={<Skeleton className="h-(--text-field-label--line-height) w-loading-short" />}>
                  <Skeleton className="h-loading-line w-loading-value" />
                </RecordProperty>
              ))}
        </RecordProperties>
      }
    >
      <p role="status" className="sr-only">
        {copy.common.loading}
      </p>
      <RecordLayout
        icon={icon}
        name={<Skeleton className="h-record-name w-loading-name max-w-full" />}
        facts={
          facts.length > 0
            ? facts.map((field) => (
                <RecordFact key={field.key} label={field.label}>
                  <Skeleton className="h-choice w-loading-short flex-none" />
                </RecordFact>
              ))
            : undefined
        }
        action={action && <Skeleton className="h-control w-loading-value" />}
        menu={menu && <Skeleton className="size-control" />}
        notes={notes && <Skeleton className={cn("box-content h-rich-text w-full rounded-card border border-transparent", richTextSize)} />}
      />
      {cards && <Skeleton className="h-loading-card w-full rounded-card" />}
    </Page>
  );
}

export function EntityRecordView({
  type,
  icon,
  title,
  documentTitle,
  values,
  menu,
  fieldsPath,
  onSave,
  errors = {},
  namePlaceholder,
  related,
  headerAction,
  recordId,
  current,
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
      current={current}
      related={relatedRecords}
      field={field}
      value={values[field.key]}
      placeholder={placeholder}
      error={errors[field.key]}
      onSave={onSave}
    />
  );
  // The facts line shows no labels, so an empty fact reads as its label ("Email", "Phone"), not a format.
  const fact = (field: FieldDefinition, placeholder = field.label) => (
    <RecordFact key={field.key} label={field.label} htmlFor={fieldControlId(idPrefix, field)} typed={webKindPart(field).saveOn === "commit"}>
      {inline(field, placeholder)}
    </RecordFact>
  );

  const details = (card.length > 0 || fieldsPath !== undefined) && (
    <RecordProperties title={copy.records.page.detailsTitle} fieldsPath={fieldsPath}>
      {card.map((field) => {
        const { placeholder = copy.common.none, wide } = webKindPart(field);
        return (
          <RecordProperty key={field.key} label={field.label} htmlFor={fieldControlId(idPrefix, field)} wide={wide}>
            {inline(field, placeholder)}
          </RecordProperty>
        );
      })}
    </RecordProperties>
  );

  const page = (
    <Page
      title={title}
      documentTitle={documentTitle}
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
        initials={showsInitials(type) && typeof values[name.key] === "string" ? initials(values[name.key] as string) || undefined : undefined}
        name={fact(name, namePlaceholder)}
        facts={facts.length > 0 ? facts.map((field) => fact(field)) : undefined}
        action={headerAction}
        menu={menu && <MoreMenu actions={menu} />}
        notes={notes && inline(notes, notes.placeholder ?? notes.label)}
      />
      {children}
    </Page>
  );
  return draftDirty === undefined ? page : <UnsavedChangesGuard when={draftDirty}>{page}</UnsavedChangesGuard>;
}
