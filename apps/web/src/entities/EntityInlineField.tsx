import { type EntityRecord, type EntityType, type EntityValues, type FieldDefinition, isRequiredField, parseEntityValues, type RelatedRecord } from "@nextrole/shared";
import { type HeldDraft, InlineField, type InlineSaveOn } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { useQueryClient } from "@tanstack/react-query";
import { recordCopyPrefix, recordKey, useUpdateEntity } from "./api";
import { sameFieldValue, webKindPart } from "./fields/kinds";

export type SaveField = (field: FieldDefinition, value: unknown) => Promise<string | null>;

export function checkEntityField(type: EntityType, field: FieldDefinition, value: unknown): string | null {
  const parsed = parseEntityValues(type, { [field.key]: value }, "update");
  return parsed.ok ? null : (parsed.errors[field.key] ?? parsed.message);
}

export function useSaveEntityField(type: EntityType, id: string): SaveField {
  const update = useUpdateEntity(type);
  const queryClient = useQueryClient();
  return async (field, value) => {
    const refusal = checkEntityField(type, field, value);
    if (refusal) return refusal;
    const before = queryClient.getQueryData<EntityRecord>(recordKey(type, id))?.values[field.key];
    await update.mutateAsync({ id, values: { [field.key]: value }, said: { kind: webKindPart(field).loses?.(before, value) === true ? "changed" : "edited" } });
    return null;
  };
}

interface EntityInlineFieldProps {
  type: EntityType;
  id: string;
  recordId?: string;
  copyPart?: string;
  current?: boolean;
  related?: EntityRecord["related"];
  onRelated?: (record: RelatedRecord) => void;
  field: FieldDefinition;
  value: unknown;
  placeholder?: string;
  error?: string;
  required?: boolean;
  values?: EntityValues;
  tint?: string;
  document?: boolean;
  draft?: boolean;
  saveOn?: InlineSaveOn;
  onSave: SaveField;
  onEnter?: () => void;
  held?: HeldDraft<unknown>;
}

const shapeOf = (field: FieldDefinition) => [field.kind, field.list, field.target, field.several && "several"].filter(Boolean).join(":");

export const fieldCopyKey = (type: EntityType, recordId: string, field: FieldDefinition, part?: string) =>
  `${recordCopyPrefix(type, recordId)}${part === undefined ? "" : `${part}/`}${field.key}/${shapeOf(field)}`;

export function EntityInlineField({
  type,
  id,
  recordId,
  copyPart,
  current = false,
  related,
  onRelated,
  field,
  value,
  placeholder,
  error,
  required,
  values,
  tint,
  document,
  draft,
  saveOn,
  onSave,
  onEnter,
  held,
}: EntityInlineFieldProps) {
  const { Control, saveOn: kindSaveOn, equals } = webKindPart(field);
  const savesWhileTyping = saveOn === "change" && kindSaveOn === "commit";
  const shape = shapeOf(field);
  return (
    <InlineField
      key={shape}
      id={id}
      value={value}
      saveOn={saveOn ?? kindSaveOn}
      equals={savesWhileTyping ? equals : (a, b) => sameFieldValue(field, a, b)}
      check={draft ? undefined : (next) => checkEntityField(type, field, next)}
      error={error}
      copy={recordId ? { key: fieldCopyKey(type, recordId, field, copyPart), current } : undefined}
      revertRefused={type.atLeastOne?.keys.some((key) => key === field.key)}
      onSave={(next) => onSave(field, next)}
      onEnter={onEnter}
      held={held}
    >
      {(control) => (
        <Control
          id={control.id}
          name={inputName(type.slug, field.key)}
          field={field}
          value={control.value}
          saved={control.saved}
          invalid={control.invalid}
          describedBy={control.describedBy}
          placeholder={placeholder}
          required={required ?? isRequiredField(type, field)}
          inPlace
          recordId={recordId}
          related={related}
          onRelated={onRelated}
          values={values}
          tint={tint}
          document={document}
          draft={draft}
          onChange={control.onChange}
          onCommit={control.commit}
        />
      )}
    </InlineField>
  );
}
