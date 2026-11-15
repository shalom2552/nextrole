import { type EntityRecord, type EntityType, type FieldDefinition, parseEntityValues } from "@jobtracker/shared";
import { toast } from "sonner";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { useUpdateEntity } from "./api";
import { webKindPart } from "./fields/kinds";

export type SaveField = (field: FieldDefinition, value: unknown) => Promise<string | null>;

export function useSaveEntityField(type: EntityType, id: string): SaveField {
  const update = useUpdateEntity(type);
  return async (field, value) => {
    const parsed = parseEntityValues(type, { [field.key]: value }, "update");
    if (!parsed.ok) return parsed.errors[field.key] ?? parsed.message;
    await update.mutateAsync({ id, values: { [field.key]: value } });
    return null;
  };
}

interface EntityInlineFieldProps {
  type: EntityType;
  id: string;
  recordId?: string;
  related?: EntityRecord["related"];
  field: FieldDefinition;
  value: unknown;
  placeholder?: string;
  error?: string;
  onSave: SaveField;
}

export function EntityInlineField({ type, id, recordId, related, field, value, placeholder, error, onSave }: EntityInlineFieldProps) {
  const { Control, saveOn, equals } = webKindPart(field);
  return (
    <InlineField id={id} value={value} saveOn={saveOn} equals={equals} error={error} onSave={(next) => onSave(field, next)} onReject={(message) => toast.error(message)}>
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
