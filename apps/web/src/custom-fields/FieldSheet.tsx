import { copy, type CustomFieldKind, customFieldKindLabels, type EntityType, type FieldDefinition, maxCustomFieldLabelLength, customFieldSettingLabels } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, LockIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconMark } from "../components/IconMark";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { type CustomFieldListing, previewCustomField, useCustomFields, useDeleteCustomField, usePatchCustomField } from "./api";
import { ChoiceField } from "./ChoiceField";
import { ConvertView } from "./ConvertView";
import { FieldGoneView } from "./FieldGoneView";
import { SwitchRow } from "../components/SwitchRow";
import { FieldSettings } from "./FieldSettings";
import { kindChoices } from "./KindFields";
import { builtInTypeLabel, listTitles } from "./kind-labels";
import { listPagePath } from "../option-lists/paths";


const dropsValues = (setting: Record<string, unknown>) => "list" in setting || "target" in setting || setting.several === false || setting.time === false || "min" in setting || "max" in setting;

function FieldSheetBody({ type, field, onDelete }: { type: EntityType; field: CustomFieldListing; onDelete: () => void }) {
  const patch = usePatchCustomField(type);
  const stack = useDialogStack();
  const nameId = useId();
  const typeId = useId();

  // A setting that can drop values is always checked first, whatever the cached count says; when it would, the sheet pushes the outcomes view and saves nothing yet.
  // Each control saves in place (`InlineField`), which shows a failure at the control.
  async function save(setting: Record<string, unknown>): Promise<string | null> {
    if (dropsValues(setting) && stack) {
      const lost = await previewCustomField(field.id, setting);
      if (lost.length > 0) {
        stack.push({ title: copy.fields.sheet.changeTitle(field.label), content: <ConvertView type={type} fieldId={field.id} fixed={setting} /> });
        return null;
      }
    }
    await patch.mutateAsync({ id: field.id, patch: setting });
    return null;
  }

  // Select needs a list and Relation a target first. Any other type saves at once unless values would clear (or the check fails), then the view shows.
  async function changeType(kind: CustomFieldKind): Promise<string | null> {
    if (kind !== "list" && kind !== "relation") {
      // A failed check opens the view anyway: it checks again and shows why it failed.
      const lost = await previewCustomField(field.id, { kind }).catch(() => null);
      if (lost?.length === 0) {
        await patch.mutateAsync({ id: field.id, patch: { kind } });
        return null;
      }
    }
    stack?.push({ title: copy.fields.sheet.changeTitle(field.label), content: <ConvertView type={type} fieldId={field.id} kind={kind} /> });
    return null;
  }

  return (
    <DialogViewBody
      note={<span className="text-help text-muted-foreground tabular-nums">{field.filled} {copy.fields.sheet.filled}</span>}
      footer={
        <Button variant="destructive" onClick={onDelete}>
          <Trash2Icon data-icon="inline-start" />
          {copy.fields.sheet.deleteButton}
        </Button>
      }
    >
      <RowGroup>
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
        <SwitchRow label={customFieldSettingLabels.showInTable} description={copy.fields.settingDescriptions.showInTable} value={field.showInTable} onSave={(showInTable) => save({ showInTable })} />
      </RowGroup>
    </DialogViewBody>
  );
}

// The sheet follows the live definition by id, so a rename or settings change shows at once.
export function CustomFieldSheet({ type, fieldId, onClose }: { type: EntityType; fieldId: string | null; onClose: () => void }) {
  const list = useCustomFields(type);
  const [shown, setShown] = useState<CustomFieldListing | null>(null);

  const live = list.data?.find((field) => field.id === fieldId) ?? null;
  if (live && live !== shown) setShown(live);
  const field = live ?? shown;
  const remove = useDeleteCustomField(type, field?.label ?? "");

  function erase() {
    if (!field) return;
    onClose();
    remove.mutate(field.id);
  }

  const gone = fieldId !== null && list.isSuccess && !live;

  return (
    <ResponsiveDialog key={field?.id} side routed open={fieldId !== null} onOpenChange={(open) => !open && onClose()} title={field?.label ?? copy.fields.sheet.fallbackTitle} description={copy.fields.sheet.description(type.labels)} autoFocus={false}>
      {field && !gone ? (
        <FieldSheetBody type={type} field={field} onDelete={erase} />
      ) : (
        <FieldGoneView onClose={onClose} />
      )}
    </ResponsiveDialog>
  );
}

export function BuiltInFieldSheet({ field, onClose }: { field: FieldDefinition | null; onClose: () => void }) {
  const [shown, setShown] = useState<FieldDefinition | null>(null);
  if (field && field !== shown) setShown(field);
  const current = field ?? shown;
  const listSlug = current?.list;

  return (
    <ResponsiveDialog
      key={current?.key}
      side
      routed
      open={field !== null}
      onOpenChange={(open) => !open && onClose()}
      title={current?.label ?? copy.fields.sheet.fallbackTitle}
      autoFocus={false}
      description={copy.fields.sheet.builtInDescription}
      titleIcon={<IconMark label={copy.fields.sheet.builtInField} icon={LockIcon} />}
    >
      {current && (
        <DialogViewBody>
          <RowGroup>
              <SettingRow label={customFieldSettingLabels.kind}>
                <span className="text-body text-muted-foreground">{builtInTypeLabel(current)}</span>
              </SettingRow>
              {listSlug && (
                <SettingRow label={customFieldSettingLabels.list}>
                  <Link
                    to={listPagePath(listSlug)}
                    className="inline-flex h-choice max-w-full items-center gap-icon-label rounded-item text-body"
                  >
                    <span className="min-w-0 truncate">{listTitles[listSlug] ?? listSlug}</span>
                    <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
                  </Link>
                </SettingRow>
              )}
          </RowGroup>
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}
