import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@jobtracker/shared";
import { Fragment, type ReactElement, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { controlByKind } from "./controls/controls";
import type { ControlProps } from "./controls/types";

interface SettingsCardProps<D extends SettingDefinitions> {
  id: string;
  title: string;
  description?: string;
  definitions: D;
  keys: readonly (keyof D & string)[];
  values: SettingsOf<D>;
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
  onDirtyChange?: (cardId: string, dirty: boolean) => void;
}

type Edits = Partial<Record<string, unknown>>;

export function SettingsCard<D extends SettingDefinitions>({
  id,
  title,
  description,
  definitions,
  keys,
  values,
  onSave,
  onDirtyChange,
}: SettingsCardProps<D>) {
  const [edits, setEdits] = useState<Edits>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const changed = Object.fromEntries(Object.entries(edits).filter(([key, value]) => !Object.is(value, values[key])));
  const dirty = Object.keys(changed).length > 0;

  useEffect(() => {
    onDirtyChange?.(id, dirty);
  }, [id, dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(id, false), [id, onDirtyChange]);

  function edit(key: string, value: unknown) {
    setEdits((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _, ...rest }) => rest);
  }

  function cancel() {
    setEdits({});
    setErrors({});
    setSaveError(null);
  }

  async function save() {
    const patch = parseSettingsPatch(definitions, changed);
    if (!patch.ok) return setErrors(patch.errors);
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(patch.value);
      setEdits({});
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3}>
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <FieldGroup>
          {keys.map((key, index) => (
            <Fragment key={key}>
              {index > 0 && <FieldSeparator />}
              <SettingRow
                settingKey={key}
                definition={definitions[key] as SettingDefinition}
                value={key in edits ? edits[key] : values[key]}
                error={errors[key]}
                onChange={(value) => edit(key, value)}
              />
            </Fragment>
          ))}
        </FieldGroup>
      </CardContent>
      <CardFooter className="justify-end gap-2 border-t">
        {saveError && <p className="mr-auto text-sm text-destructive">{saveError}</p>}
        <Button variant="outline" disabled={!dirty || saving} onClick={cancel}>
          Cancel
        </Button>
        <Button disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </CardFooter>
    </Card>
  );
}

interface SettingRowProps {
  settingKey: string;
  definition: SettingDefinition;
  value: unknown;
  error: string | undefined;
  onChange: (value: unknown) => void;
}

function SettingRow({ settingKey, definition, value, error, onChange }: SettingRowProps) {
  const id = `setting-${settingKey}`;
  const descriptionId = definition.description ? `${id}-description` : undefined;
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;

  return (
    <Field orientation="responsive" data-invalid={error ? true : undefined}>
      <FieldContent>
        <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
        {definition.description && <FieldDescription id={descriptionId}>{definition.description}</FieldDescription>}
        <FieldError>{error}</FieldError>
      </FieldContent>
      <Control
        id={id}
        definition={definition}
        value={value as never}
        invalid={Boolean(error)}
        describedBy={descriptionId}
        onChange={onChange}
      />
    </Field>
  );
}
