import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { InlineField } from "./InlineField";
import { SettingRow } from "./SettingRow";

interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onSave: (value: boolean) => Promise<string | null>;
}

// An on/off setting as a row; it saves the moment it is switched.
export function SwitchRow({ label, description, value, onSave }: SwitchRowProps) {
  const id = useId();
  const descriptionId = description ? `${id}-description` : undefined;
  return (
    <SettingRow label={label} htmlFor={id} description={description} descriptionId={descriptionId}>
      <InlineField id={id} value={value} saveOn="change" onSave={onSave}>
        {(control) => (
          <Switch
            id={control.id}
            checked={control.value}
            aria-invalid={control.invalid || undefined}
            aria-describedby={[descriptionId, control.describedBy].filter(Boolean).join(" ") || undefined}
            onCheckedChange={control.onChange}
          />
        )}
      </InlineField>
    </SettingRow>
  );
}
