import { type EntityRecord, type EntityType, type FieldDefinition, parseEntityValues } from "@jobtracker/shared";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { recordCopyPrefix, useUpdateEntity } from "./api";
import { webKindPart } from "./fields/kinds";

export type SaveField = (field: FieldDefinition, value: unknown) => Promise<string | null>;

// The shared parser's verdict on one field's value: its message, or null when it can be saved.
export function checkEntityField(type: EntityType, field: FieldDefinition, value: unknown): string | null {
  const parsed = parseEntityValues(type, { [field.key]: value }, "update");
  return parsed.ok ? null : (parsed.errors[field.key] ?? parsed.message);
}

export function useSaveEntityField(type: EntityType, id: string): SaveField {
  const update = useUpdateEntity(type);
  return async (field, value) => {
    const refusal = checkEntityField(type, field, value);
    if (refusal) return refusal;
    await update.mutateAsync({ id, values: { [field.key]: value } });
    return null;
  };
}

interface EntityInlineFieldProps {
  type: EntityType;
  id: string;
  recordId?: string;
  // True once the record was read from the server since its page opened.
  current?: boolean;
  related?: EntityRecord["related"];
  field: FieldDefinition;
  value: unknown;
  placeholder?: string;
  error?: string;
  onSave: SaveField;
}

export function EntityInlineField({ type, id, recordId, current = false, related, field, value, placeholder, error, onSave }: EntityInlineFieldProps) {
  const { Control, saveOn, equals } = webKindPart(field);
  return (
    <InlineField
      id={id}
      value={value}
      saveOn={saveOn}
      equals={equals}
      check={(next) => checkEntityField(type, field, next)}
      error={error}
      copy={recordId ? { key: recordCopyPrefix(type, recordId) + field.key, current } : undefined}
      onSave={(next) => onSave(field, next)}
    >
      {(control) => (
        <Control
          id={control.id}
          name={inputName(type.slug, field.key)}
          field={field}
          value={control.value}
          invalid={control.invalid}
          describedBy={control.describedBy}
          placeholder={placeholder}
          inPlace
          recordId={recordId}
          related={related}
          onChange={control.onChange}
          onCommit={control.commit}
        />
      )}
    </InlineField>
  );
}
