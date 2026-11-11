import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingKey,
  type Settings,
  settingDefinitions,
} from "@jobtracker/shared";
import { useState } from "react";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSection, settingsSections } from "./sections";

export function SettingsPage() {
  const settings = useSettings();

  return (
    <div className="mx-auto w-full max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      {settings.isPending && <Skeleton className="mt-6 h-24" />}
      {settings.isError && <p className="mt-6 text-destructive">{settings.error.message}</p>}
      {settings.data && (
        <div className="mt-6 flex flex-col gap-8">
          {settingsSections.map((section) => (
            <SectionFields key={section.title} section={section} settings={settings.data} />
          ))}
        </div>
      )}
    </div>
  );
}

function SectionFields({ section, settings }: { section: SettingsSection; settings: Settings }) {
  return (
    <FieldSet>
      <FieldLegend>{section.title}</FieldLegend>
      <FieldGroup>
        {section.keys.map((key) => (
          <IntegerField key={`${key}:${settings[key]}`} settingKey={key} value={settings[key]} />
        ))}
      </FieldGroup>
    </FieldSet>
  );
}

function IntegerField({ settingKey, value }: { settingKey: SettingKey; value: number }) {
  const definition: SettingDefinition = settingDefinitions[settingKey];
  const update = useUpdateSettings();
  const [draft, setDraft] = useState(String(value));
  const [invalid, setInvalid] = useState<string | null>(null);
  const id = `setting-${settingKey}`;
  const error = invalid ?? update.error?.message;

  function commit() {
    if (draft === String(value)) return;
    const patch = parseSettingsPatch(settingDefinitions, { [settingKey]: draft === "" ? Number.NaN : Number(draft) });
    if (!patch.ok) return setInvalid(patch.message);
    setInvalid(null);
    update.mutate(patch.value);
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={definition.min}
        max={definition.max}
        step={1}
        className="w-32"
        value={draft}
        aria-invalid={error ? true : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
      />
      {definition.unit && <FieldDescription>In {definition.unit}.</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}
