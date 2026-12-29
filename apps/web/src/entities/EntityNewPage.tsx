import {
  copy,
  type EntityRecord,
  type EntityType,
  type EntityValues,
  emptyEntityValues,
  entityTypeOf,
  fixedListOf,
  fixedValueOf,
  type FieldDefinition,
  type FieldErrors,
  type RelatedRecord,
  hasStartingValue,
  isStoredField,
  localInstant,
  initialListOf,
  isCalendarDay,
  isIsoInstant,
  linkRuleErrors,
  initialOption,
  parseEntityValues,
  reminderOf,
  type ResolvedEntityType,
  startingValue,
} from "@nextrole/shared";
import { useCanGoBack, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useResolvedType } from "../custom-fields/api";
import { useCreateEntity, useEntities } from "./api";
import { fieldsPagePath } from "../option-lists/paths";
import { EntityRecordSkeleton, EntityRecordView, fieldControlId } from "./EntityRecordView";
import { checkEntityField, type SaveField } from "./EntityInlineField";
import { placed } from "./fields/controls";
import { sameJson } from "./fields/equals";
import { sameFieldValue } from "./fields/kinds";
import { listParent, listPath, newLabel, recordPath } from "./paths";
import { recordPageFields } from "./record-page";
import { useRelatedRecord } from "./use-record-identity";
import { ApiError } from "../api/client";
import { loadFailure } from "../api/query-client";
import { ActionRow } from "../components/page-parts";
import { LoadError } from "../components/LoadError";
import { useMarkFormBarShown } from "../components/open-sheets";
import { Page } from "../components/Page";
import { useListDefinitionOf, useOptionLists } from "../option-lists/api";
import { showErrorToast } from "../undo/undo";
import { canHover } from "@/lib/can-hover";
import { searchParam } from "@/lib/search-param";
import { useBelow } from "../hooks/use-below";

type Extra = (values: EntityValues) => EntityValues;

export interface NewRowProps {
  id: string;
  values: EntityValues;
  related: EntityRecord["related"];
  error?: string;
  onExtra: (extra: Extra | null) => void;
}

export interface NewRow {
  key: string;
  Row: (props: NewRowProps) => ReactElement | null;
}

interface NewPageProps {
  type: EntityType;
  icon: LucideIcon;
  caption?: boolean;
  newRow?: NewRow;
}

export function EntityNewPage({ type: builtIn, icon, caption = false, newRow }: NewPageProps) {
  const { type, fields } = useResolvedType(builtIn);
  const failure = loadFailure(fields);
  if (failure) {
    return (
      <Page title={newLabel(type)} layout="record" parent={listParent(type)}>
        <LoadError title={copy.records.page.loadFieldsError(type.labels)} error={failure} onRetry={() => void fields.refetch()} />
      </Page>
    );
  }
  if (!fields.data) return <EntityRecordSkeleton type={type} icon={icon} caption={caption} />;
  return <NewRecordForm type={type} icon={icon} caption={caption} newRow={newRow} />;
}

function NewRecordForm({ type, icon, caption, newRow }: Omit<NewPageProps, "type" | "caption"> & { type: ResolvedEntityType; caption: boolean }) {
  const start = useDraftStart(type);
  const draft = useEntityDraft(type, start.values);
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const [extra, setExtra] = useState<Extra | null>(null);
  const related = { ...start.related, ...picked };
  const create = useCreateEntity(type);
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const idPrefix = useId();
  const name = recordPageFields(type).name;
  const nameId = name.computed ? null : fieldControlId(idPrefix, name);
  const phone = useBelow("md");
  const rowId = `${idPrefix}-new-row`;

  useEffect(() => {
    const control = nameId ? document.getElementById(nameId) : null;
    if (control instanceof HTMLButtonElement && !canHover()) return;
    control?.focus();
  }, [nameId]);

  function refuse(errors: FieldErrors) {
    draft.refuse(errors);
    const refused = type.fields.find((field) => errors[field.key]);
    if (refused) focusControl(document.getElementById(fieldControlId(idPrefix, refused)));
    else if (newRow && errors[newRow.key]) focusControl(document.getElementById(rowId));
  }

  const editField: SaveField = async (field, value) => {
    const refusal = checkEntityField(type, field, value);
    draft.edit(field.key, value, refusal);
    return refusal;
  };

  async function save() {
    const parsed = parseEntityValues(type, draft.shown, "create");
    if (!parsed.ok) return refuse(parsed.errors);
    const payload = { ...Object.fromEntries(type.fields.filter(isStoredField).map((field) => [field.key, draft.shown[field.key]])), ...extra?.(draft.shown) };
    let id: string;
    try {
      id = (await create.mutateAsync(payload)).data.id;
    } catch (error) {
      if (error instanceof ApiError && error.errors && Object.keys(error.errors).length > 0) refuse(error.errors);
      else showErrorToast(error, copy.records.page.createError(type.labels));
      return;
    }
    await navigate({ to: recordPath(type, id), replace: true, ignoreBlocker: true });
  }

  const [saveNext, setSaveNext] = useState(false);
  const saveNow = useEffectEvent(() => void save());
  useEffect(() => {
    if (!saveNext) return;
    setSaveNext(false);
    saveNow();
  }, [saveNext]);

  const buttons = (
    <>
      <Button variant="outline" onClick={() => (canGoBack ? router.history.back() : navigate({ to: listPath(type), replace: true }))}>
        {copy.common.cancel}
      </Button>
      <Button disabled={create.isPending} onClick={() => void save()}>
        {copy.common.save}
      </Button>
    </>
  );
  return (
    <EntityRecordView
      type={type}
      icon={icon}
      title={newLabel(type)}
      idPrefix={idPrefix}
      draftDirty={draft.dirty}
      values={draft.shown}
      errors={draft.errors}
      namePlaceholder={name.kind === "relation" ? undefined : newLabel(type)}
      relatedRecords={related}
      fieldsPath={fieldsPagePath(type.slug)}
      notesCaption={caption && <p aria-hidden className="h-(--text-caption--line-height)" />}
      formActions={phone ? undefined : buttons}
      onSave={editField}
      onNameEnter={() => setSaveNext(true)}
      onRelated={(record) => setPicked((current) => ({ ...current, [record.id]: record }))}
      detailsEnd={
        newRow && (
          <newRow.Row
            id={rowId}
            values={draft.shown}
            related={related}
            error={draft.errors[newRow.key]}
            onExtra={(next) => {
              setExtra(() => next);
              draft.refuse(({ [newRow.key]: _, ...rest }) => rest);
            }}
          />
        )
      }
    >
      {phone && createPortal(<FormBar>{buttons}</FormBar>, document.body)}
    </EntityRecordView>
  );
}

function focusControl(element: HTMLElement | null) {
  const control = element instanceof HTMLFieldSetElement ? [...element.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")].at(-1) : element;
  control?.focus({ preventScroll: true });
  (element?.closest("[data-slot=record-property]") ?? element)?.scrollIntoView({ block: "center" });
}

function FormBar({ children }: { children: ReactNode }) {
  useMarkFormBarShown();
  return (
    <ActionRow data-slot="record-form-bar" data-fill-row="" className="fixed inset-x-0 z-20 border-t bg-background px-edge py-inset">
      {children}
    </ActionRow>
  );
}

function askedIds(field: FieldDefinition, asked: unknown): string[] {
  if (field.kind !== "relation") return [];
  if (typeof asked === "string") return [asked];
  return field.several && Array.isArray(asked) ? [...new Set(asked.filter((id): id is string => typeof id === "string"))] : [];
}

function useDraftStart(type: ResolvedEntityType): { values: EntityValues; related: EntityRecord["related"] } {
  const search: Record<string, unknown> = useSearch({ strict: false });
  const [now] = useState(() => new Date());
  const initials = useMemo(
    () =>
      type.fields.flatMap((field) => {
        const definition = initialListOf(field);
        return definition ? [{ key: field.key, definition }] : [];
      }),
    [type],
  );
  const lists = useOptionLists(useMemo(() => initials.map(({ definition }) => definition), [initials]));
  const named = type.fields.flatMap((field) => {
    const target = field.kind === "relation" ? entityTypeOf(field.target) : undefined;
    return target ? askedIds(field, search[field.key]).map((id) => ({ field, type: target, id })) : [];
  });
  const records = useEntities(named);
  const definitionOf = useListDefinitionOf();
  const asked = type.fields.flatMap((field) => {
    const id = search[field.key];
    return field.kind === "singleOption" && typeof id === "string" ? [{ key: field.key, id, definition: definitionOf(field.list) }] : [];
  });
  const askedLists = useOptionLists(asked.map(({ definition }) => definition));
  const toRelated = useRelatedRecord();

  const values = emptyEntityValues(type);
  const related: NonNullable<EntityRecord["related"]> = {};
  for (const field of type.fields) if (hasStartingValue(field)) values[field.key] = startingValue(field, now);
  initials.forEach(({ key, definition }, index) => {
    const options = lists[index]?.data;
    values[key] = (options && initialOption(definition, options)?.id) ?? null;
  });
  asked.forEach(({ key, id }, index) => {
    if (askedLists[index]?.data?.some((option) => option.id === id)) values[key] = id;
  });
  for (const field of type.fields) {
    const value = search[field.key];
    if (field.kind === "checkbox" && typeof value === "boolean") values[field.key] = value;
    if (field.kind === "fixedOption" && isStoredField(field) && fixedValueOf(fixedListOf(field.fixedList), value)) values[field.key] = value;
    const text = searchParam(value);
    if (field.kind === "text" && isStoredField(field) && typeof text === "string") values[field.key] = text;
    if (field.kind === "reminder" && isCalendarDay(value)) values[field.key] = reminderOf({ at: placed(value, null), timed: false }, "never");
    else if (field.kind === "reminder" && isIsoInstant(value)) values[field.key] = reminderOf({ at: new Date(value).toISOString(), timed: true }, "never");
    if (field.kind === "followUp" && isCalendarDay(value)) values[field.key] = { at: placed(value, null), timed: false };
    else if (field.kind === "followUp" && isIsoInstant(value)) values[field.key] = { at: new Date(value).toISOString(), timed: true };
    if (field.kind === "date" && isStoredField(field) && isCalendarDay(value)) values[field.key] = field.time ? localInstant(value, now.getHours(), now.getMinutes()).toISOString() : value;
    else if (field.kind === "date" && isStoredField(field) && field.time && isIsoInstant(value)) values[field.key] = new Date(value).toISOString();
  }
  named.forEach(({ field, type: target }, index) => {
    const record = records[index]?.data;
    if (!record) return;
    values[field.key] = field.several ? [...((values[field.key] as string[] | null) ?? []), record.id] : record.id;
    related[record.id] = toRelated(target, record);
  });
  return useSameContent({ values, related });
}

function useSameContent<T>(value: T): T {
  const [kept, setKept] = useState(value);
  if (sameJson(kept, value)) return kept;
  setKept(value);
  return value;
}

function useEntityDraft(type: EntityType, values: EntityValues) {
  const [edits, setEdits] = useState<EntityValues>({});
  const [errors, setErrors] = useState<FieldErrors>({});

  const shown = Object.fromEntries(type.fields.map((field) => [field.key, Object.hasOwn(edits, field.key) ? edits[field.key] : values[field.key]]));
  const dirty = type.fields.some((field) => Object.hasOwn(edits, field.key) && !sameFieldValue(field, edits[field.key], values[field.key]));

  return {
    shown,
    dirty,
    errors,
    edit(key: string, value: unknown, error: string | null) {
      setEdits((current) => ({ ...current, [key]: value }));
      const linkKeys: readonly string[] = type.atLeastOne?.keys ?? [];
      const ruled = linkKeys.includes(key) ? linkRuleErrors(type, { ...shown, [key]: value }) : undefined;
      setErrors(({ [key]: _, ...rest }) => {
        const kept = ruled ? Object.fromEntries(Object.entries(rest).filter(([other]) => !linkKeys.includes(other) || Object.hasOwn(ruled, other))) : rest;
        return error ? { ...kept, [key]: error } : kept;
      });
    },
    refuse: setErrors,
  };
}
