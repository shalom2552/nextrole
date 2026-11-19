import { customFieldKindLabels, type CustomFieldKind, type EntitySlug, type EntityType, isNewList, type ListChoice, maxListTitleLength, customFieldSettingLabels } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, useDialogView } from "../components/ResponsiveDialog";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { type CustomFieldPatch, previewCustomField, useCustomFields, usePatchCustomField } from "./api";
import { cardRow, cardRowText } from "../components/CardRow";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { cn } from "@/lib/utils";
import { defaultTarget, LinksToRow } from "./KindFields";
import { FieldGoneView } from "./FieldGoneView";
import { ListPicker } from "./ListPicker";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LoadError } from "../components/LoadError";

type ConvertViewProps = {
  type: EntityType;
  fieldId: string;
} & ({ kind: CustomFieldKind; fixed?: undefined } | { fixed: CustomFieldPatch; kind?: undefined });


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
    return <FieldGoneView onClose={view.close} />;
  }

  const lost = preview.data ?? [];
  const count = lost.length;
  const ready = preview.isSuccess && !save.isPending;
  const confirmLabel = fixed ? (count > 0 ? `Change and clear ${count}` : "Save") : count > 0 ? `Change and clear ${count}` : "Change type";

  async function confirm() {
    if (!patch) return;
    setFailure(null);
    try {
      await save.mutateAsync({ id: fieldId, patch, lost });
      view.close();
    } catch (thrown) {
      setFailure(errorMessage(thrown));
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
      <div className="flex flex-col gap-cards">
        {kind && (
          <RowGroup>
            <SettingRow label="New type">
              <span className="text-body text-muted-foreground">{customFieldKindLabels[kind]}</span>
            </SettingRow>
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
              <SettingRow label={customFieldSettingLabels.list} htmlFor={listId}>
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
                  onChange={(event) => setPicked({ new: event.target.value })}
                />
              </SettingRow>
            )}
          </RowGroup>
        )}
        {preview.isPending && patch && <p className="text-body text-muted-foreground">Checking…</p>}
        {preview.isError && !preview.isFetching && (
          <LoadError title="Couldn't check what would be cleared" error={preview.error} onRetry={() => void preview.refetch()} inline />
        )}
        {preview.isSuccess && count === 0 && (
          <p className="text-body">{kind === "list" && list && isNewList(list) && field.filled > 0 ? "Its values become options." : "No values will be lost."}</p>
        )}
        {preview.isSuccess && count > 0 && (
          <RowGroup title={count === 1 ? "1 value will be cleared" : `${count} values will be cleared`}>
            <ul aria-label="Values to clear">
              {lost.map((loss) => (
                <li key={loss.id} className={cn(cardRow, cardRowText, "flex items-center justify-between gap-option-columns text-body last:border-b-0")}>
                  <span className="min-w-0 truncate">{loss.title}</span>
                  <span className="min-w-0 truncate text-muted-foreground">{loss.value}</span>
                </li>
              ))}
            </ul>
          </RowGroup>
        )}
        {failure && <ErrorText>{failure}</ErrorText>}
      </div>
    </DialogViewBody>
  );
}
