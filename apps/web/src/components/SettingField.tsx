import type { ReactNode } from "react";
import { InlineField, type InlineFieldControl, type InlineSaveOn } from "./InlineField";
import { filling, SettingRow, type SettingRowLayout } from "./SettingRow";

interface SettingFieldProps<T> {
  id: string;
  label: string;
  description?: string;
  layout?: SettingRowLayout;
  value: T;
  saveOn: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  check: (value: T) => string | null;
  onSave: (value: T) => Promise<string | null>;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

export function SettingField<T>({ id, label, description, layout, value, saveOn, equals, check, onSave, children }: SettingFieldProps<T>) {
  const descriptionId = description ? `${id}-description` : undefined;
  return (
    <SettingRow label={label} htmlFor={id} description={description} descriptionId={descriptionId} layout={layout}>
      <InlineField id={id} value={value} saveOn={saveOn} equals={equals} check={check} onSave={onSave} boxed className={layout && filling.has(layout) ? "w-full" : undefined}>
        {(control) => children({ ...control, describedBy: [descriptionId, control.describedBy].filter(Boolean).join(" ") || undefined })}
      </InlineField>
    </SettingRow>
  );
}
