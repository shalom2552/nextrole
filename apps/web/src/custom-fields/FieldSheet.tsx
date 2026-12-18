import {
  copy,
  type CustomFieldKind,
  customFieldKindLabels,
  type EntityType,
  type FieldDefinition,
  maxCustomFieldLabelLength,
  customFieldSettingLabels,
  type CustomFieldDefinition,
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, LockIcon, Trash2Icon } from "lucide-react";
import { useId } from "react";
import { useLast } from "../hooks/use-last";
import { Button } from "@/components/ui/button";
import { IconMark } from "../components/IconMark";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { previewCustomField, useCustomFields, useDeleteCustomField, useFieldsOnCards, useFilledCounts, usePatchCustomField } from "./api";
import { ChoiceField } from "../components/ChoiceField";
import { ConvertView } from "./ConvertView";
import { FieldGoneView } from "./FieldGoneView";
import { SwitchRow } from "../components/SwitchRow";
import { FieldSettings } from "./FieldSettings";
import { kindChoices } from "./KindFields";
import { builtInTypeLabel, listTitles } from "./kind-labels";
import { listPagePath } from "../option-lists/paths";

const dropsValues = (setting: Record<string, unknown>) => "list" in setting || "target" in setting || setting.several === false || setting.time === false || "min" in setting || "max" in setting;

function FieldSheetBody({ type, field, onDelete }: { type: EntityType; field: CustomFieldDefinition; onDelete: () => void }) {
  const patch = usePatchCustomField(type);
  const filled = useFilledCounts(type).data?.[field.id];
  const cardLine = useFieldsOnCards(type).canBeLine.has(field.id);
  const stack = useDialogStack();
  const nameId = useId();
  const typeId = useId();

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

  async function changeType(kind: CustomFieldKind): Promise<string | null> {
    if (kind !== "list" && kind !== "relation") {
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
      note={<span className="text-help text-muted-foreground tabular-nums">{filled !== undefined && copy.fields.sheet.filled(filled)}</span>}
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
        {cardLine && (
          <SwitchRow label={customFieldSettingLabels.showOnCards} description={copy.fields.settingDescriptions.showOnCards} value={field.showOnCards} onSave={(showOnCards) => save({ showOnCards })} />
        )}
        {field.kind === "date" && (
          <SwitchRow
            label={customFieldSettingLabels.showOnCalendar}
            description={copy.fields.settingDescriptions.showOnCalendar}
            value={field.showOnCalendar}
            onSave={(showOnCalendar) => save({ showOnCalendar })}
          />
        )}
      </RowGroup>
    </DialogViewBody>
  );
}

export function CustomFieldSheet({ type, fieldId, onClose }: { type: EntityType; fieldId: string | null; onClose: () => void }) {
  const list = useCustomFields(type);
  const live = list.data?.find((field) => field.id === fieldId) ?? null;
  const field = useLast(live);
  const remove = useDeleteCustomField(type, field?.label ?? "");

  function erase() {
    if (!field) return;
    onClose();
    remove.mutate(field.id);
  }

  const gone = fieldId !== null && list.isSuccess && !live;

  return (
    <ResponsiveDialog
      key={field?.id}
      side
      routed
      open={fieldId !== null}
      onOpenChange={(open) => !open && onClose()}
      title={field?.label ?? copy.fields.sheet.fallbackTitle}
      description={copy.fields.sheet.description(type.labels)}
      autoFocus={false}
    >
      {gone ? (
        <FieldGoneView onClose={onClose} />
      ) : (
        <Loaded query={list} title={copy.fields.rows.loadError} loading={<LoadingBlock size="card" />}>
          {() => field && <FieldSheetBody type={type} field={field} onDelete={erase} />}
        </Loaded>
      )}
    </ResponsiveDialog>
  );
}

export function BuiltInFieldSheet({ field, onClose }: { field: FieldDefinition | null; onClose: () => void }) {
  const current = useLast(field);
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
                <Link to={listPagePath(listSlug)} className="inline-flex h-choice max-w-full items-center gap-icon-label rounded-item text-body">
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
