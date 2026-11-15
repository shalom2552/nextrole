import { type CustomFieldKind, type EntitySlug, type EntityType, isNewList, type ListChoice, maxListTitleLength } from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, useDialogView } from "../components/ResponsiveDialog";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { type CustomFieldPatch, previewCustomField, useCustomFields, usePatchCustomField } from "./api";
import { SettingRow } from "../components/SettingRow";
import { defaultTarget, LinksToRow } from "./KindFields";
import { ListPicker } from "./ListPicker";
import { customFieldKindLabels } from "./kind-labels";

type ConvertViewProps = {
  type: EntityType;
  fieldId: string;
} & ({ kind: CustomFieldKind; fixed?: undefined } | { fixed: CustomFieldPatch; kind?: undefined });

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : "Couldn't save.");

function patchFor(kind: CustomFieldKind | null, list: ListChoice | null, target: EntitySlug): CustomFieldPatch | null {
  if (!kind) return null;
  if (kind === "relation") return { kind, target, several: false };
  if (kind !== "list") return { kind };
  return list ? { kind, list, several: false } : null;
}

// The sheet's pushed view for a type or settings change that can drop values: shows what the api says would be cleared before anything is saved.
export function ConvertView({ type, fieldId, kind, fixed }: ConvertViewProps) {
  const view = useDialogView();
  const fields = useCustomFields(type);
  const save = usePatchCustomField(type);
  const listId = useId();
  const [picked, setPicked] = useState<ListChoice | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pickedTarget, setPickedTarget] = useState<EntitySlug | null>(null);
  const target = pickedTarget ?? defaultTarget(type);
  const field = fields.data?.find((candidate) => candidate.id === fieldId);
  const nameId = useId();
  // Type Select starts on a new list named after the field.
  const list = picked ?? (field ? { new: field.label } : null);
  const patch = fixed ?? patchFor(kind ?? null, list, target);
  // A new list's name doesn't change what is lost, so typing it doesn't re-run the preview.
  const previewPatch = fixed ?? patchFor(kind ?? null, list && isNewList(list) ? { new: field?.label ?? "" } : list, target);

  const preview = useQuery({
    queryKey: ["custom-field-preview", fieldId, previewPatch, field],
    queryFn: () => previewCustomField(fieldId, previewPatch as CustomFieldPatch),
    enabled: previewPatch !== null && field !== undefined,
    gcTime: 0,
    retry: false,
  });

  if (!field) {
    return (
      <DialogViewBody footer={<Button variant="outline" onClick={view.close}>Close</Button>}>
        <p className="text-body text-muted-foreground">This field was deleted.</p>
      </DialogViewBody>
    );
  }

  const lost = preview.data ?? [];
  const count = lost.length;
  const ready = preview.isSuccess && !save.isPending;
  const confirmLabel = fixed ? (count > 0 ? `Change and clear ${count}` : "Save") : count > 0 ? `Change and clear ${count}` : "Change type";

  async function confirm() {
    if (!patch) return;
    setFailure(null);
    try {
      await save.mutateAsync({ id: fieldId, patch, lost, name: field?.label });
      view.close();
    } catch (thrown) {
      setFailure(messageOf(thrown));
      void preview.refetch();
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            Cancel
          </Button>
          <Button type="button" variant={count > 0 ? "destructive" : "default"} disabled={!ready} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {kind && (
          <SettingRow label="Type">
            <span className="text-body text-muted-foreground">{customFieldKindLabels[kind]}</span>
          </SettingRow>
        )}
        {kind === "relation" && (
          <LinksToRow
            value={target}
            onSave={(next) => {
              setPickedTarget(next);
              setFailure(null);
              return null;
            }}
          />
        )}
        {kind === "list" && (
          <SettingRow label="List" htmlFor={listId}>
            <ListPicker
              id={listId}
              value={list}
              fieldName={field.label}
              onSave={(next) => {
                setPicked(next);
                setFailure(null);
                return null;
              }}
            />
          </SettingRow>
        )}
        {kind === "list" && list && isNewList(list) && (
          <SettingRow label="List name" htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName("lists", "new-list-name")}
              maxLength={maxListTitleLength}
              value={list.new}
              className="text-right"
              onChange={(event) => setPicked({ new: event.target.value })}
            />
          </SettingRow>
        )}
        {preview.isPending && patch && <p className="text-body text-muted-foreground">Checking…</p>}
        {preview.isError && (
          <p role="alert" className="text-caption text-destructive">
            {messageOf(preview.error)}
          </p>
        )}
        {preview.isSuccess && (
          <p className="text-body">
            {count === 0
              ? kind === "list" && list && isNewList(list) && field.filled > 0
                ? "Its values become options."
                : "No values will be lost."
              : count === 1
                ? "1 value will be cleared:"
                : `${count} values will be cleared:`}
          </p>
        )}
        {preview.isSuccess && count > 0 && (
          <ul aria-label="Values to clear" className="max-h-picker-list overflow-y-auto rounded-control border">
            {lost.map((loss) => (
              <li key={loss.id} className="flex justify-between gap-icon-label px-picker-item-x py-picker-item-y text-body">
                <span className="truncate">{loss.title}</span>
                <span className="truncate text-muted-foreground">{loss.value}</span>
              </li>
            ))}
          </ul>
        )}
        {failure && (
          <p role="alert" className="text-caption text-destructive">
            {failure}
          </p>
        )}
      </div>
    </DialogViewBody>
  );
}
