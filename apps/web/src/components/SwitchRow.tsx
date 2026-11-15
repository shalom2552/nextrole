import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { InlineField } from "./InlineField";
import { SettingRow } from "./SettingRow";

// An on/off setting as a row; it saves the moment it is switched.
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
