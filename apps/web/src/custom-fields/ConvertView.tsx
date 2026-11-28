import { copy, customFieldKindLabels, type CustomFieldKind, type EntitySlug, type EntityType, isNewList, type ListChoice, maxListTitleLength, customFieldSettingLabels } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, useDialogView } from "../components/ResponsiveDialog";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { type CustomFieldPatch, previewCustomField, useCustomFields, useFilledCounts, usePatchCustomField } from "./api";
import { CardRow } from "../components/CardRow";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { defaultTarget, LinksToRow } from "./KindFields";
import { FieldGoneView } from "./FieldGoneView";
import { ListPicker } from "./ListPicker";
import { failureMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LoadError } from "../components/LoadError";
import { loadFailure } from "../api/query-client";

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

export function ConvertView({ type, fieldId, kind, fixed }: ConvertViewProps) {
  const view = useDialogView();
  const fields = useCustomFields(type);
  const counts = useFilledCounts(type);
  const countsFailure = loadFailure(counts);
  const filled = counts.data === undefined ? undefined : (counts.data[fieldId] ?? 0);
  const save = usePatchCustomField(type);
  const listId = useId();
  const [picked, setPicked] = useState<ListChoice | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pickedTarget, setPickedTarget] = useState<EntitySlug | null>(null);
  const target = pickedTarget ?? defaultTarget(type);
  const field = fields.data?.find((candidate) => candidate.id === fieldId);
  const nameId = useId();
  const list = picked ?? (field ? { new: field.label } : null);
  const patch = fixed ?? patchFor(kind ?? null, list, target);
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
  const failed = copy.fields.convert.saveError(field.label);
  const count = lost.length;
  const toNewList = kind === "list" && list !== null && isNewList(list);
  const outcome = !toNewList ? copy.fields.convert.nothingLost : filled === undefined ? null : filled > 0 ? copy.fields.convert.becomeOptions : copy.fields.convert.nothingLost;
  const ready = preview.isSuccess && !save.isPending;
  const confirmLabel = fixed ? (count > 0 ? copy.fields.convert.changeAndClear : copy.fields.convert.saveLabel) : count > 0 ? copy.fields.convert.changeAndClear : copy.fields.convert.changeTypeLabel;

  async function confirm() {
    if (!patch) return;
    setFailure(null);
    try {
      await save.mutateAsync({ id: fieldId, patch, lost });
      view.close();
    } catch (thrown) {
      setFailure(failureMessage(thrown, failed));
      void preview.refetch();
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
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
            <SettingRow label={copy.fields.convert.newType}>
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
              <SettingRow label={copy.fields.list.nameLabel} htmlFor={nameId} grow>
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
        {preview.isPending && patch && <p className="text-body text-muted-foreground">{copy.fields.convert.checking}</p>}
        {preview.isError && !preview.isFetching && (
          <LoadError title={copy.fields.convert.checkError} error={preview.error} onRetry={() => void preview.refetch()} inline />
        )}
        {preview.isSuccess && count === 0 &&
          (outcome ? (
            <p className="text-body">{outcome}</p>
          ) : countsFailure ? (
            <LoadError title={copy.fields.rows.countsLoadError} error={countsFailure} onRetry={() => void counts.refetch()} inline />
          ) : (
            <p className="text-body text-muted-foreground">{copy.fields.convert.checking}</p>
          ))}
        {preview.isSuccess && count > 0 && (
          <>
            <p className="text-body">{copy.fields.convert.clearedTitle(count)}</p>
            <RowGroup>
              <ul aria-label={copy.fields.convert.clearedLabel}>
                {lost.map((loss) => (
                  <CardRow key={loss.id} as="li" className="justify-between text-body">
                    <span className="min-w-0 truncate">{loss.title}</span>
                    <span className="min-w-0 truncate text-muted-foreground">{loss.value}</span>
                  </CardRow>
                ))}
              </ul>
            </RowGroup>
          </>
        )}
        {failure && <ErrorText>{failure}</ErrorText>}
      </div>
    </DialogViewBody>
  );
}
