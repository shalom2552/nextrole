import { type CustomFieldKind, customFieldKindLabels, type EntityType, type FieldDefinition, maxCustomFieldLabelLength, customFieldSettingLabels } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, LockIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { SettingRow } from "../components/SettingRow";
import { type CustomFieldListing, previewCustomField, useCustomFields, useDeleteCustomField, usePatchCustomField } from "./api";
import { ChoiceField } from "./ChoiceField";
import { ConvertView } from "./ConvertView";
import { FieldGoneView } from "./FieldGoneView";
import { SwitchRow } from "../components/SwitchRow";
import { FieldSettings } from "./FieldSettings";
import { kindChoices } from "./KindFields";
import { builtInTypeLabel, listTitles } from "./kind-labels";
import { errorMessage } from "../api/client";
import { listPagePath } from "../option-lists/paths";


const dropsValues = (setting: Record<string, unknown>) => "list" in setting || "target" in setting || setting.several === false || setting.time === false || "min" in setting || "max" in setting;

function FieldSheetBody({ type, field, onDelete }: { type: EntityType; field: CustomFieldListing; onDelete: () => void }) {
  const patch = usePatchCustomField(type);
  const stack = useDialogStack();
  const nameId = useId();
  const typeId = useId();

  // A setting that can drop values is always checked first, whatever the cached count says; when it would, the sheet pushes the outcomes view and saves nothing yet.
  async function save(setting: Record<string, unknown>): Promise<string | null> {
    try {
      if (dropsValues(setting) && stack) {
        const lost = await previewCustomField(field.id, setting);
        if (lost.length > 0) {
          stack.push({ title: `Change ${field.label}`, content: <ConvertView type={type} fieldId={field.id} fixed={setting} /> });
          return null;
        }
      }
      await patch.mutateAsync({ id: field.id, patch: setting });
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  // Select needs a list and Relation a target first. Any other type saves at once unless values would clear (or the check fails), then the view shows.
  async function changeType(kind: CustomFieldKind): Promise<string | null> {
    if (kind !== "list" && kind !== "relation") {
      // A failed check opens the view anyway: it checks again and shows why it failed.
      const lost = await previewCustomField(field.id, { kind }).catch(() => null);
      if (lost?.length === 0) {
        try {
          await patch.mutateAsync({ id: field.id, patch: { kind } });
          return null;
        } catch (failure) {
          return errorMessage(failure);
        }
      }
    }
    stack?.push({ title: "Change type", content: <ConvertView type={type} fieldId={field.id} kind={kind} /> });
    return null;
  }

  return (
    <DialogViewBody
      note={<span className="text-field-label text-muted-foreground">{field.filled} filled</span>}
      footer={
        <Button variant="destructive" onClick={onDelete}>
          <Trash2Icon data-icon="inline-start" />
          Delete field
        </Button>
      }
    >
      <div className="flex flex-col">
        <SettingRow label={customFieldSettingLabels.label} htmlFor={nameId} grow>
          <InlineField id={nameId} value={field.label} onSave={(label) => save({ label })} className="w-full">
            {(control) => (
              <LineInput
                id={control.id}
                {...nativeInput.text}
                name={inputName(type.slug, "custom-field-name")}
                maxLength={maxCustomFieldLabelLength}
                value={control.value}
                aria-invalid={control.invalid || undefined}
                aria-describedby={control.describedBy}
                className="text-right"
                onChange={(event) => control.onChange(event.target.value)}
              />
            )}
          </InlineField>
        </SettingRow>
        <SettingRow label={customFieldSettingLabels.kind} htmlFor={typeId}>
          <ChoiceField<CustomFieldKind>
            id={typeId}
            label={customFieldSettingLabels.kind}
            value={field.kind}
            placeholder={customFieldKindLabels[field.kind]}
            choices={kindChoices}
            onSave={changeType}
          />
        </SettingRow>
        <FieldSettings field={field} onSetting={save} />
        <SwitchRow label={customFieldSettingLabels.showInTable} value={field.showInTable} onSave={(showInTable) => save({ showInTable })} />
      </div>
    </DialogViewBody>
  );
}

// The sheet follows the live definition by id, so a rename or settings change shows at once.
export function CustomFieldSheet({ type, fieldId, onClose }: { type: EntityType; fieldId: string | null; onClose: () => void }) {
  const list = useCustomFields(type);
  const remove = useDeleteCustomField(type);
  const [confirming, setConfirming] = useState(false);
  const [shown, setShown] = useState<CustomFieldListing | null>(null);

  const live = list.data?.find((field) => field.id === fieldId) ?? null;
  if (live && live !== shown) setShown(live);
  const field = live ?? shown;

  function erase() {
    if (!field) return;
    setConfirming(false);
    onClose();
    remove.mutate(field.id);
  }

  const gone = fieldId !== null && list.isSuccess && !live;

  return (
    <>
      <ResponsiveDialog key={field?.id} side open={fieldId !== null} onOpenChange={(open) => !open && onClose()} title={field?.label ?? "Field"} autoFocus={false}>
        {field && !gone ? (
          <FieldSheetBody type={type} field={field} onDelete={() => (field.filled > 0 ? setConfirming(true) : erase())} />
        ) : (
          <FieldGoneView onClose={onClose} />
        )}
      </ResponsiveDialog>
      <ConfirmDialog
        open={confirming}
        title={`Delete “${field?.label ?? "field"}”?`}
        body={`Its values on ${field?.filled ?? 0} ${(field?.filled ?? 0) === 1 ? "record" : "records"} will be deleted too.`}
        confirmLabel="Delete"
        onConfirm={erase}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

export function BuiltInFieldSheet({ field, onClose }: { field: FieldDefinition | null; onClose: () => void }) {
  const [shown, setShown] = useState<FieldDefinition | null>(null);
  if (field && field !== shown) setShown(field);
  const current = field ?? shown;
  const listSlug = current?.list;

  return (
    <ResponsiveDialog key={current?.key} side open={field !== null} onOpenChange={(open) => !open && onClose()} title={current?.label ?? "Field"} autoFocus={false}>
      {current && (
        <DialogViewBody>
          <div className="flex flex-col">
            <p className="flex items-start gap-icon-label border-b py-option-row-y text-body text-muted-foreground">
              <LockIcon aria-hidden className="mt-0.5 size-icon shrink-0 text-faint" />
              Built-in field. It can't be changed or deleted.
            </p>
            <SettingRow label={customFieldSettingLabels.kind}>
              <span className="text-body text-muted-foreground">{builtInTypeLabel(current)}</span>
            </SettingRow>
            {listSlug && (
              <SettingRow label={customFieldSettingLabels.list}>
                <Link
                  to={listPagePath(listSlug)}
                  className="inline-flex h-choice items-center gap-icon-label rounded-item text-body outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 truncate">{listTitles[listSlug] ?? listSlug}</span>
                  <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
                </Link>
              </SettingRow>
            )}
          </div>
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}
