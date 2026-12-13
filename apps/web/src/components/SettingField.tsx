import type { FieldsResult } from "@nextrole/shared";
import type { ReactNode } from "react";
import { InlineField, type InlineFieldControl, type InlineSaveOn } from "./InlineField";
import { fillsRow, SettingRow, type SettingRowLayout } from "./SettingRow";

export interface FieldSaver<K extends string> {
  check: (key: K, value: unknown) => string | null;
  save: (key: K, value: unknown) => Promise<string | null>;
}

export function fieldSaver<K extends string, P>(parse: (patch: Record<string, unknown>) => FieldsResult<P>, write: (patch: P) => Promise<unknown>): FieldSaver<K> {
  function parsed(key: K, value: unknown): { ok: true; value: P } | { ok: false; refusal: string } {
    const patch = parse({ [key]: value });
    return patch.ok ? patch : { ok: false, refusal: patch.errors[key] ?? patch.message };
  }
  return {
    check(key, value) {
      const patch = parsed(key, value);
      return patch.ok ? null : patch.refusal;
    },
    async save(key, value) {
      const patch = parsed(key, value);
      if (!patch.ok) return patch.refusal;
      await write(patch.value);
      return null;
    },
  };
}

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
  beside?: ReactNode;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

export function SettingField<T>({ id, label, description, layout, value, saveOn, equals, check, onSave, beside, children }: SettingFieldProps<T>) {
  const descriptionId = description ? `${id}-description` : undefined;
  const field = (
    <InlineField id={id} value={value} saveOn={saveOn} equals={equals} check={check} onSave={onSave} boxed className={layout && fillsRow.has(layout) ? "w-full" : undefined}>
      {(control) => children({ ...control, describedBy: [descriptionId, control.describedBy].filter(Boolean).join(" ") || undefined })}
    </InlineField>
  );
  return (
    <SettingRow label={label} htmlFor={id} description={description} descriptionId={descriptionId} layout={layout}>
      {beside ? (
        <div className="flex items-center gap-x-setting-columns *:flex *:flex-col *:items-end">
          {beside}
          {field}
        </div>
      ) : (
        field
      )}
    </SettingRow>
  );
}
