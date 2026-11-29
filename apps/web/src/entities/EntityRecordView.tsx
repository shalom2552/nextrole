import { copy, type EntityRecord, type EntityType, type EntityValues, type FieldDefinition, isEmptyValue, isStoredField, linkRuleErrors } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { richTextSize } from "../components/rich-text/RichTextFrame";
import { type Action, MoreMenu } from "../components/Actions";
import { Page } from "../components/Page";
import { RecordFact, RecordFoot, RecordLayout, RecordProperties, RecordProperty, RecordSwitch } from "../components/RecordLayout";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useToday } from "../hooks/use-today";
import { EntityInlineField, type SaveField } from "./EntityInlineField";
import { webKindPart } from "./fields/kinds";
import { listPart } from "./fields/list-parts";
import { initials } from "../components/Avatar";
import { showsInitials } from "./look";
import { usePaletteHex } from "../option-lists/colors";
import { listParent } from "./paths";
import { recordPageFields } from "./record-page";
import { usePanelBeside } from "./use-panel-beside";

export type ComputedControl = { control: (id: string) => ReactNode } | { shown: ReactNode };

export type ComputedControls = Readonly<Partial<Record<string, ComputedControl>>>;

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
  stamp?: ReactNode;
  recordId?: string;
  current?: boolean;
  relatedRecords?: EntityRecord["related"];
  idPrefix?: string;
  draftDirty?: boolean;
  controls?: ComputedControls;
  children?: ReactNode;
}

export const fieldControlId = (idPrefix: string, field: FieldDefinition) => `${idPrefix}-${field.key}`;

const unknownRows = ["a", "b", "c", "d", "e"];

export function EntityRecordSkeleton({ type, icon, menu = false, action = false, cards = false }: { type: EntityType; icon: LucideIcon; menu?: boolean; action?: boolean; cards?: boolean }) {
  const { facts, switches, notes, tint, card } = recordPageFields(type);
  const beside = usePanelBeside();
  const switchRow =
    switches.length > 0 &&
    switches.map((field) => (
      <RecordSwitch key={field.key}>
        <Skeleton className="h-control w-full md:w-loading-value" />
      </RecordSwitch>
    ));
  return (
    <Page
      title={type.labels.title.one}
      documentTitle={[type.labels.title.many]}
      layout="record"
      parent={listParent(type)}
      panel={
        <RecordProperties title={copy.records.page.detailsTitle} switches={beside && switchRow}>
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
                <RecordFact key={field.key} label={field.label} wide={webKindPart(field).wide}>
                  <Skeleton className={cn("w-loading-short flex-none", webKindPart(field).wide ? "h-reminder" : "h-choice")} />
                </RecordFact>
              ))
            : undefined
        }
        action={action && <Skeleton className="h-control w-loading-value" />}
        menu={menu && <Skeleton className="size-control" />}
        switches={!beside && switchRow}
        notes={notes && <Skeleton className={cn("box-content h-rich-text w-full rounded-card border border-transparent", richTextSize)} />}
        foot={
          tint && (
            <RecordFoot label={tint.label}>
              <Skeleton className="h-choice w-loading-short" />
            </RecordFoot>
          )
        }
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
  stamp,
  recordId,
  current,
  relatedRecords,
  idPrefix: givenPrefix,
  draftDirty,
  controls = {},
  children,
}: EntityRecordViewProps) {
  const ownPrefix = useId();
  const idPrefix = givenPrefix ?? ownPrefix;
  const { name, facts, switches, notes, tint, card: all } = recordPageFields(type);
  const applies = (field: FieldDefinition) => type.recordPage.appliesWhen?.[field.key]?.(values) ?? true;
  const beside = usePanelBeside();
  const draft = draftDirty !== undefined;
  const card = draft ? all.filter(isStoredField) : all;
  const notesTint = usePaletteHex()(tint === null ? null : (values[tint.key] as string | null));

  const holdsLastLink = (field: FieldDefinition) => !draft && linkRuleErrors(type, { ...values, [field.key]: [] }, { [field.key]: [] })[field.key] !== undefined;
  const controlOf = (field: FieldDefinition) => (field.computed ? controls[field.key] : undefined);
  const labelFor = (field: FieldDefinition) => {
    const given = controlOf(field);
    return field.computed && !(given && "control" in given) ? undefined : fieldControlId(idPrefix, field);
  };
  const shownOf = (field: FieldDefinition) => {
    const given = controlOf(field);
    return given && ("control" in given ? given.control(fieldControlId(idPrefix, field)) : given.shown);
  };
  const inline = (field: FieldDefinition, placeholder?: string, tint?: string) =>
    shownOf(field) ??
    (field.computed ? (
      <ComputedValue field={field} value={values[field.key]} values={values} related={relatedRecords} placeholder={placeholder} />
    ) : (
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
        required={holdsLastLink(field) || undefined}
        disabled={!applies(field) || undefined}
        values={values}
        tint={tint}
        onSave={onSave}
      />
    ));
  const shownFacts = facts.filter((field) => !field.computed || controlOf(field) || !isEmptyValue(values[field.key]));
  const fact = (field: FieldDefinition, placeholder = field.label) => {
    const { saveOn, wide } = webKindPart(field);
    return (
      <RecordFact key={field.key} label={field.label} htmlFor={labelFor(field)} typed={saveOn === "commit" && !wide} wide={wide}>
        {inline(field, placeholder)}
      </RecordFact>
    );
  };

  const switchRow = switches.length > 0 && switches.map((field) => <RecordSwitch key={field.key}>{inline(field)}</RecordSwitch>);
  const details = (card.length > 0 || (beside && (all.length > 0 || switches.length > 0 || fieldsPath !== undefined))) && (
    <RecordProperties
      title={copy.records.page.detailsTitle}
      fieldsPath={fieldsPath}
      switches={beside && switchRow}
    >
      {card.map((field) => {
        const { placeholder = copy.common.none, wide } = webKindPart(field);
        return (
          <RecordProperty key={field.key} label={field.label} htmlFor={labelFor(field)} wide={wide}>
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
        name={name.computed ? <ComputedName name={values[name.key]} placeholder={namePlaceholder} /> : fact(name, namePlaceholder)}
        facts={shownFacts.length > 0 ? shownFacts.map((field) => fact(field)) : undefined}
        action={headerAction}
        menu={menu && <MoreMenu actions={menu} />}
        switches={!beside && switchRow}
        notes={
          notes &&
          (type.recordPage.tallNotes ? (
            <div data-slot="tall-notes">{inline(notes, notes.placeholder ?? notes.label, notesTint)}</div>
          ) : (
            inline(notes, notes.placeholder ?? notes.label, notesTint)
          ))
        }
        foot={
          tint && (
            <RecordFoot label={tint.label} htmlFor={labelFor(tint)} end={stamp}>
              {inline(tint, copy.optionLists.colors.none)}
            </RecordFoot>
          )
        }
      />
      {children}
    </Page>
  );
  return draft ? <UnsavedChangesGuard when={draftDirty === true}>{page}</UnsavedChangesGuard> : page;
}

function ComputedName({ name, placeholder }: { name: unknown; placeholder?: string }) {
  const text = typeof name === "string" && name !== "" ? name : null;
  return (
    <p data-slot="record-name-text" data-placeholder={text === null || undefined} className="py-hairline text-record-title wrap-break-word data-placeholder:text-faint">
      {text ?? placeholder}
    </p>
  );
}

function ComputedValue({ field, value, values, related, placeholder }: { field: FieldDefinition; value: unknown; values: EntityValues; related?: EntityRecord["related"]; placeholder?: string }) {
  const Cell = listPart(field)?.Cell;
  const today = useToday();
  if (!Cell || isEmptyValue(value)) {
    return (
      <span data-slot="computed-value" className="min-w-0 truncate text-body text-faint">
        {placeholder}
      </span>
    );
  }
  return (
    <span data-slot="computed-value" className="min-w-0 truncate text-body">
      <Cell field={field} value={value} plain related={related} values={values} today={today} />
    </span>
  );
}
