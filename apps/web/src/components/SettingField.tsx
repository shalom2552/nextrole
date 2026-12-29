import type { FieldsResult } from "@nextrole/shared";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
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
  name?: ReactNode;
  description?: string;
  layout?: SettingRowLayout;
  value: T;
  saveOn: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  check: (value: T) => string | null;
  onSave: (value: T) => Promise<string | null>;
  before?: ReactNode;
  beside?: ReactNode;
  inert?: boolean;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

const columns = ["", "", "grid-cols-[auto_auto] max-md:grid-cols-[1fr_auto]", "grid-cols-[auto_auto_auto]"];

export function SettingField<T>({ id, label, name, description, layout, value, saveOn, equals, check, onSave, before, beside, inert, children }: SettingFieldProps<T>) {
  const descriptionId = description ? `${id}-description` : undefined;
  const field = (
    <InlineField
      id={id}
      value={value}
      saveOn={saveOn}
      equals={equals}
      check={check}
      onSave={onSave}
      boxed
      className={layout && (layout === "under-on-phone" || fillsRow.has(layout)) ? "w-full" : undefined}
    >
      {(control) => children({ ...control, describedBy: [descriptionId, control.describedBy].filter(Boolean).join(" ") || undefined })}
    </InlineField>
  );
  return (
    <SettingRow label={label} name={name} htmlFor={id} description={description} descriptionId={descriptionId} layout={layout} inert={inert}>
      {before || beside !== undefined ? (
        <div data-setting-parts="" className={cn("grid items-center gap-x-setting-columns *:contents", columns[[before, beside, true].filter(Boolean).length])}>
          {before && <div>{before}</div>}
          {beside}
          {field}
        </div>
      ) : (
        field
      )}
    </SettingRow>
  );
}
