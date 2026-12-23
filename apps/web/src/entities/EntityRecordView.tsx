import { copy, type EntityRecord, type EntityType, type EntityValues, type FieldDefinition, isEmptyValue, isStoredField, linkRuleErrors, type RelatedRecord } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { richTextSize } from "../components/rich-text/RichTextFrame";
import { type Action, MoreMenu } from "../components/Actions";
import { Page } from "../components/Page";
import { ActionRow } from "../components/page-parts";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty, RecordSwitch } from "../components/RecordLayout";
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
  onNameEnter?: () => void;
  errors?: Partial<Record<string, string>>;
  namePlaceholder?: string;
  related?: ReactNode;
  notesCaption?: ReactNode;
  headerAction?: ReactNode;
  formActions?: ReactNode;
  recordId?: string;
  current?: boolean;
  relatedRecords?: EntityRecord["related"];
  onRelated?: (record: RelatedRecord) => void;
  idPrefix?: string;
  draftDirty?: boolean;
  controls?: ComputedControls;
  banner?: ReactNode;
  detailsEnd?: ReactNode;
  children?: ReactNode;
}

export const fieldControlId = (idPrefix: string, field: FieldDefinition) => `${idPrefix}-${field.key}`;

const unknownRows = ["a", "b", "c", "d", "e"];

export const recordMenuSelector = "[data-record-menu]";

const recordMenu = { "data-record-menu": "" };

export function EntityRecordSkeleton({
  type,
  icon,
  saved = false,
  menu = false,
  action,
  caption = false,
  cards = false,
}: {
  type: EntityType;
  icon: LucideIcon;
  saved?: boolean;
  menu?: boolean;
  action?: boolean;
  caption?: boolean;
  cards?: boolean;
}) {
  const { facts, switches, notes, fieldCards, panelCards, card } = recordPageFields(type);
  const isDocument = Boolean(type.recordPage.document);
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
      document={isDocument}
      parent={listParent(type)}
      panel={
        <>
          {panelCards.map((field) => (
            <Skeleton key={field.key} className="box-content h-card-header w-full rounded-card border border-transparent" />
          ))}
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
        </>
      }
    >
      <p role="status" className="sr-only">
        {copy.common.loading}
      </p>
      <RecordLayout
        icon={icon}
        document={isDocument}
        initials={saved && showsInitials(type) ? "" : undefined}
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
        action={action && <Skeleton className="h-control w-loading-value max-sm:w-control" />}
        menu={menu && <Skeleton className="size-control" />}
        switches={!beside && switchRow}
        notes={notes && <Skeleton className={cn("box-content w-full rounded-frame border border-transparent", isDocument ? "h-note-skeleton" : "h-rich-text", richTextSize)} />}
        caption={caption && <Skeleton className="h-(--text-caption--line-height) w-loading-value" />}
      />
      {cards && <Skeleton className="h-loading-card w-full rounded-card" />}
      {fieldCards.map((field) => (
        <Skeleton key={field.key} className="box-content h-card-header w-full rounded-card border border-transparent" />
      ))}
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
  onNameEnter,
  errors = {},
  namePlaceholder,
  related,
  notesCaption,
  headerAction,
  formActions,
  recordId,
  current,
  relatedRecords,
  onRelated,
  idPrefix: givenPrefix,
  draftDirty,
  controls = {},
  banner,
  detailsEnd,
  children,
}: EntityRecordViewProps) {
  const ownPrefix = useId();
  const idPrefix = givenPrefix ?? ownPrefix;
  const placed = recordPageFields(type);
  const shows = (field: FieldDefinition) => type.recordPage.shownWhen?.[field.key]?.(values) ?? true;
  const { name, notes, tint, fieldCards, panelCards } = placed;
  const isDocument = Boolean(type.recordPage.document);
  const facts = placed.facts.filter(shows);
  const switches = placed.switches.filter(shows);
  const all = placed.card.filter(shows);
  const appliesRule = (field: FieldDefinition) => type.recordPage.appliesWhen?.[field.key];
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
  const editable = (field: FieldDefinition, placeholder?: string, tint?: string, document?: boolean) => {
    const rule = appliesRule(field);
    const applies = rule?.(values) ?? true;
    const control = (
      <EntityInlineField
        type={type}
        id={fieldControlId(idPrefix, field)}
        recordId={recordId}
        current={current}
        related={relatedRecords}
        onRelated={onRelated}
        field={field}
        value={applies ? values[field.key] : null}
        placeholder={placeholder}
        error={errors[field.key]}
        required={holdsLastLink(field) || undefined}
        values={values}
        tint={tint}
        document={document}
        draft={draft || undefined}
        onSave={onSave}
        onEnter={field === name ? onNameEnter : undefined}
      />
    );
    return rule ? (
      <fieldset disabled={!applies} data-slot="applies-when" className="contents">
        {control}
      </fieldset>
    ) : (
      control
    );
  };
  const inline = (field: FieldDefinition, placeholder?: string, tint?: string, document?: boolean) =>
    shownOf(field) ??
    (field.computed ? <ComputedValue field={field} value={values[field.key]} values={values} related={relatedRecords} placeholder={placeholder} /> : editable(field, placeholder, tint, document));
  const shownFacts = facts.filter((field) => !field.computed || controlOf(field) || !isEmptyValue(values[field.key]));
  const fact = (field: FieldDefinition, placeholder = field.placeholder ?? field.label) => {
    const { saveOn } = webKindPart(field);
    return (
      <RecordFact key={field.key} label={field.label} htmlFor={labelFor(field)} typed={saveOn === "commit"}>
        {inline(field, placeholder)}
      </RecordFact>
    );
  };

  const switchRow = switches.length > 0 && switches.map((field) => <RecordSwitch key={field.key}>{inline(field)}</RecordSwitch>);
  const details = (card.length > 0 || fieldsPath !== undefined || (beside && (all.length > 0 || switches.length > 0))) && (
    <RecordProperties title={copy.records.page.detailsTitle} fieldsPath={fieldsPath} switches={beside && switchRow}>
      {card.map((field) => {
        const { placeholder = copy.common.none, wide } = webKindPart(field);
        return (
          <RecordProperty key={field.key} label={field.label} htmlFor={labelFor(field)} wide={wide}>
            {inline(field, placeholder)}
          </RecordProperty>
        );
      })}
      {detailsEnd}
    </RecordProperties>
  );

  const panelCardNodes =
    panelCards.length > 0 &&
    panelCards.map((field) => (
      <div key={field.key} data-slot="field-card">
        {inline(field)}
      </div>
    ));

  const page = (
    <Page
      title={title}
      documentTitle={documentTitle}
      layout="record"
      document={isDocument}
      parent={listParent(type)}
      banner={banner}
      panel={
        (panelCardNodes || details || related) && (
          <>
            {panelCardNodes}
            {details}
            {related}
          </>
        )
      }
    >
      <RecordLayout
        icon={icon}
        document={isDocument}
        tint={isDocument ? notesTint : undefined}
        initials={showsInitials(type) && typeof values[name.key] === "string" ? initials(values[name.key] as string) || undefined : undefined}
        name={name.computed ? <ComputedName name={values[name.key]} placeholder={namePlaceholder} /> : fact(name, namePlaceholder)}
        facts={shownFacts.length > 0 ? shownFacts.map((field) => fact(field)) : undefined}
        action={headerAction}
        menu={menu && <MoreMenu actions={menu} look={isDocument ? "ghost" : "outline"} size={isDocument ? "icon" : undefined} trigger={recordMenu} />}
        switches={!beside && switchRow}
        notes={notes && inline(notes, notes.placeholder ?? notes.label, isDocument ? undefined : notesTint, isDocument)}
        caption={notesCaption}
      />
      {children}
      {fieldCards.map((field) => (
        <div key={field.key} data-slot="field-card">
          {inline(field)}
        </div>
      ))}
      {formActions && (
        <ActionRow data-slot="record-form-end" className="justify-end">
          {formActions}
        </ActionRow>
      )}
    </Page>
  );
  return draft ? <UnsavedChangesGuard when={draftDirty === true}>{page}</UnsavedChangesGuard> : page;
}

function ComputedName({ name, placeholder }: { name: unknown; placeholder?: string }) {
  const text = typeof name === "string" && name !== "" ? name : null;
  return (
    <p data-placeholder={text === null || undefined} className="py-hairline text-record-title wrap-break-word data-placeholder:text-faint">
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
