import {
  copy,
  type EntityRecord,
  type EntityType,
  type EntityValues,
  emptyEntityValues,
  entityTypeOf,
  type FieldErrors,
  initialListOf,
  initialOption,
  parseEntityValues,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { useCanGoBack, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useResolvedType } from "../custom-fields/api";
import { useCreateEntity, useEntities } from "./api";
import { EntityRecordSkeleton, EntityRecordView, fieldControlId } from "./EntityRecordView";
import { checkEntityField, type SaveField } from "./EntityInlineField";
import { sameJson } from "./fields/equals";
import { sameFieldValue } from "./fields/kinds";
import { listParent, listPath, newLabel, recordPath } from "./paths";
import { recordPageFields } from "./record-page";
import { useRelatedRecord } from "./use-record-identity";
import { ApiError } from "../api/client";
import { loadFailure } from "../api/query-client";
import { ActionRow } from "../components/Actions";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { useListDefinitionOf, useOptionLists } from "../option-lists/api";
import { showErrorToast } from "../undo/undo";
import { canHover } from "@/lib/can-hover";
import { useBelow } from "../hooks/use-below";

export function EntityNewPage({ type: builtIn, icon }: { type: EntityType; icon: LucideIcon }) {
  const { type, fields } = useResolvedType(builtIn);
  const failure = loadFailure(fields);
  if (failure) {
    return (
      <Page title={newLabel(type)} layout="record" parent={listParent(type)}>
        <LoadError title={copy.records.page.loadFieldsError(type.labels)} error={failure} onRetry={() => void fields.refetch()} />
      </Page>
    );
  }
  if (!fields.data) return <EntityRecordSkeleton type={type} icon={icon} />;
  return <NewRecordForm type={type} icon={icon} />;
}

function NewRecordForm({ type, icon }: { type: ResolvedEntityType; icon: LucideIcon }) {
  const start = useDraftStart(type);
  const draft = useEntityDraft(type, start.values);
  const create = useCreateEntity(type);
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const idPrefix = useId();
  const name = recordPageFields(type).name;
  const nameId = fieldControlId(idPrefix, name);
  const phone = useBelow("md");

  useEffect(() => {
    const control = document.getElementById(nameId);
    if (control instanceof HTMLButtonElement && !canHover()) return;
    control?.focus();
  }, [nameId]);

  function refuse(errors: FieldErrors) {
    draft.refuse(errors);
    const first = type.fields.find((field) => errors[field.key]);
    if (first) document.getElementById(fieldControlId(idPrefix, first))?.focus();
  }

  const editField: SaveField = async (field, value) => {
    const refusal = checkEntityField(type, field, value);
    draft.edit(field.key, value, refusal);
    return refusal;
  };

  async function save() {
    const parsed = parseEntityValues(type, draft.shown, "create");
    if (!parsed.ok) return refuse(parsed.errors);
    const payload = draft.shown;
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
      relatedRecords={start.related}
      headerAction={phone ? undefined : buttons}
      onSave={editField}
    >
      {phone && createPortal(<FormBar>{buttons}</FormBar>, document.body)}
    </EntityRecordView>
  );
}

function FormBar({ children }: { children: ReactNode }) {
  return (
    <ActionRow data-slot="record-form-bar" className="fixed inset-x-0 z-20 border-t bg-background px-edge py-inset *:flex-1">
      {children}
    </ActionRow>
  );
}

function useDraftStart(type: ResolvedEntityType): { values: EntityValues; related: EntityRecord["related"] } {
  const search: Record<string, unknown> = useSearch({ strict: false });
  const initials = useMemo(
    () => type.fields.flatMap((field) => {
      const definition = initialListOf(field);
      return definition ? [{ key: field.key, definition }] : [];
    }),
    [type],
  );
  const lists = useOptionLists(useMemo(() => initials.map(({ definition }) => definition), [initials]));
  const named = type.fields.flatMap((field) => {
    const id = search[field.key];
    const target = field.kind === "relation" && !field.several ? entityTypeOf(field.target) : undefined;
    return target && typeof id === "string" ? [{ key: field.key, type: target, id }] : [];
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
  }
  named.forEach(({ key, type: target }, index) => {
    const record = records[index]?.data;
    if (!record) return;
    values[key] = record.id;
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
      setErrors(({ [key]: _, ...rest }) => (error ? { ...rest, [key]: error } : rest));
    },
    refuse: setErrors,
  };
}
