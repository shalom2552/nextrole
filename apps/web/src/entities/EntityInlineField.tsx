import { type EntityRecord, type EntityType, type FieldDefinition, isRequiredField, parseEntityValues } from "@nextrole/shared";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { recordCopyPrefix, useUpdateEntity } from "./api";
import { sameFieldValue, webKindPart } from "./fields/kinds";

export type SaveField = (field: FieldDefinition, value: unknown) => Promise<string | null>;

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
  current?: boolean;
  related?: EntityRecord["related"];
  field: FieldDefinition;
  value: unknown;
  placeholder?: string;
  error?: string;
  onSave: SaveField;
}

export function EntityInlineField({ type, id, recordId, current = false, related, field, value, placeholder, error, onSave }: EntityInlineFieldProps) {
  const { Control, saveOn } = webKindPart(field);
  const shape = [field.kind, field.list, field.target, field.several && "several"].filter(Boolean).join(":");
  return (
    <InlineField
      key={shape}
      id={id}
      value={value}
      saveOn={saveOn}
      equals={(a, b) => sameFieldValue(field, a, b)}
      check={(next) => checkEntityField(type, field, next)}
      error={error}
      copy={recordId ? { key: `${recordCopyPrefix(type, recordId)}${field.key}/${shape}`, current } : undefined}
      revertRefused={type.atLeastOne?.keys.some((key) => key === field.key)}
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
          required={isRequiredField(type, field)}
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
