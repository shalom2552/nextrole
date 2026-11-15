import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { InlineField } from "../components/InlineField";
import { inputName, nativeInput } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { useDialogStack } from "../components/ResponsiveDialog";
import { ListEditView } from "../option-lists/ListEditView";
import { useListTitle } from "../option-lists/api";
import type { CustomFieldListing } from "./api";
import { LinksToRow } from "./KindFields";
import { ListPicker } from "./ListPicker";

type OnSetting = (setting: Record<string, unknown>) => Promise<string | null>;

function BoundRow({ field, bound, onSetting }: { field: CustomFieldListing & { kind: "number" }; bound: "min" | "max"; onSetting: OnSetting }) {
  const id = useId();
  const name = bound === "min" ? "Min" : "Max";

  const save = (value: number | null) => onSetting({ [bound]: value });

  return (
    <SettingRow label={name} htmlFor={id}>
      <InlineField id={id} value={field[bound]} onSave={save}>
        {(control) => (
          <Input
            id={control.id}
            name={inputName(field.entityType, `custom-field-${bound}`)}
            {...nativeInput.number}
            className="w-input-number text-right"
            value={control.value === null ? "" : String(control.value)}
            aria-invalid={control.invalid || undefined}
            aria-describedby={control.describedBy}
            onChange={(event) => control.onChange(event.target.value === "" ? null : Number(event.target.value))}
          />
        )}
      </InlineField>
    </SettingRow>
  );
}

export function SwitchRow({ label, value, onSave }: { label: string; value: boolean; onSave: (value: boolean) => Promise<string | null> }) {
  const id = useId();
  return (
    <SettingRow label={label} htmlFor={id}>
      <InlineField id={id} value={value} saveOn="change" onSave={onSave}>
        {(control) => <Switch id={control.id} checked={control.value} aria-invalid={control.invalid || undefined} aria-describedby={control.describedBy} onCheckedChange={control.onChange} />}
      </InlineField>
    </SettingRow>
  );
}

export interface FieldSettingsProps {
  field: CustomFieldListing;
  onSetting: OnSetting;
}

export function FieldSettings({ field, onSetting }: FieldSettingsProps) {
  switch (field.kind) {
    case "list":
      return <ListRows field={field} onSetting={onSetting} />;
    case "relation":
      return (
        <>
          <LinksToRow value={field.target} onSave={(target) => onSetting({ target })} />
          <SwitchRow label="Allow multiple" value={field.several} onSave={(several) => onSetting({ several })} />
        </>
      );
    case "number":
      return (
        <>
          <BoundRow field={field} bound="min" onSetting={onSetting} />
          <BoundRow field={field} bound="max" onSetting={onSetting} />
        </>
      );
    case "date":
      return <SwitchRow label="Include time" value={field.time} onSave={(time) => onSetting({ time })} />;
    default:
      return null;
  }
}

function ListRows({ field, onSetting }: { field: CustomFieldListing & { kind: "list" }; onSetting: OnSetting }) {
  const id = useId();
  const stack = useDialogStack();
  const listTitle = useListTitle();
  return (
    <>
      <SettingRow label="List" htmlFor={id}>
        <ListPicker
          id={id}
          value={field.list}
          fieldName={field.label}
          onSave={(list) => onSetting({ list })}
          footer={
            stack
              ? { label: "Edit list", onSelect: () => stack.push({ title: listTitle(field.list), content: <ListEditView listRef={field.list} /> }) }
              : undefined
          }
        />
      </SettingRow>
      <SwitchRow label="Allow multiple" value={field.several} onSave={(several) => onSetting({ several })} />
    </>
  );
}
