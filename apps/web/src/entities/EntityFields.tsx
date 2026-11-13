import {
  type EntityType,
  type EntityValues,
  type FieldDefinition,
  parseEntityValues,
} from "@jobtracker/shared";
import { useId, useState } from "react";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { inputName } from "../components/native-input";
import { fieldGrid, wideField } from "./field-grid";
import { webKindPart } from "./fields/kinds";

type Errors = Partial<Record<string, string>>;

// Edits to some of a record's fields on top of `values`, checked with the shared parser before they are sent.
export function useEntityDraft(type: EntityType, fields: readonly FieldDefinition[], values: EntityValues, initialEdits: EntityValues = {}) {
  const [edits, setEdits] = useState<EntityValues>(initialEdits);
  const [errors, setErrors] = useState<Errors>({});

  const shown = Object.fromEntries(fields.map((field) => [field.key, Object.hasOwn(edits, field.key) ? edits[field.key] : values[field.key]]));
  const changed = Object.fromEntries(
    fields
      .filter((field) => Object.hasOwn(edits, field.key) && !webKindPart(field).equals(edits[field.key], values[field.key]))
      .map((field) => [field.key, edits[field.key]]),
  );

  return {
    shown,
    changed,
    dirty: Object.keys(changed).length > 0,
    errors,
    edit(key: string, value: unknown) {
      setEdits((current) => ({ ...current, [key]: value }));
      setErrors(({ [key]: _, ...rest }) => rest);
    },
    reset() {
      setEdits({});
      setErrors({});
    },
    // The new record's values when they parse; otherwise their errors show by their fields.
    check(payload: EntityValues): EntityValues | null {
      const parsed = parseEntityValues(type, payload, "create");
      if (parsed.ok) return payload;
      setErrors(parsed.errors);
      return null;
    },
  };
}

interface EntityFieldsProps {
  type: EntityType;
  fields: readonly FieldDefinition[];
  values: EntityValues;
  errors: Errors;
  onChange: (key: string, value: unknown) => void;
  // Two columns from `lg` on a record's page; one in narrow places such as a dialog.
  columns: 1 | 2;
}

export function EntityFields({ type, fields, values, errors, onChange, columns }: EntityFieldsProps) {
  const idPrefix = useId();
  return (
    <FieldGroup className={cn("gap-fields", columns === 2 && fieldGrid)}>
      {fields.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        const error = errors[field.key];
        const { Control, wide, placeholder } = webKindPart(field);
        const spans = columns === 2 && wide;
        return (
          <Field key={field.key} data-invalid={error ? true : undefined} className={cn("gap-label", spans && wideField)}>
            <FieldLabel htmlFor={id} className="text-field-label">
              {field.label}
            </FieldLabel>
            <Control id={id} name={inputName(type.slug, field.key)} field={field} value={values[field.key]} invalid={Boolean(error)} placeholder={placeholder} onChange={(value) => onChange(field.key, value)} />
            <FieldError>{error}</FieldError>
          </Field>
        );
      })}
    </FieldGroup>
  );
}
