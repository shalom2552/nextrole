import { type CustomFieldKind, customFieldKindLabels, customFieldKinds, type EntitySlug, type EntityType, linkableTypes, customFieldSettingLabels } from "@nextrole/shared";
import { useId } from "react";
import { SettingRow } from "../components/SettingRow";
import { ChoiceField } from "./ChoiceField";

// Salary goes right after Number in the menu, so the kinds that hold a number read together. The stored list keeps its
// order, as the database's check on the kind is written from it.
const menuKinds = customFieldKinds.flatMap((kind): CustomFieldKind[] => (kind === "salary" ? [] : kind === "number" ? [kind, "salary"] : [kind]));
export const kindChoices = menuKinds.map((kind) => ({ value: kind, label: customFieldKindLabels[kind] }));

const targetChoices = linkableTypes.map((type) => ({ value: type.slug as EntitySlug, label: type.labels.title.many }));

// A new Relation starts on the other kind of record, since a field pointing at its own type is the rarer want.
export function defaultTarget(type: EntityType): EntitySlug {
  return ((targetChoices.find((choice) => choice.value !== type.slug) ?? targetChoices[0]) as { value: EntitySlug }).value;
}

interface LinksToRowProps {
  value: EntitySlug;
  onSave: (target: EntitySlug) => string | null | Promise<string | null>;
}

export function LinksToRow({ value, onSave }: LinksToRowProps) {
  const id = useId();
  return (
    <SettingRow label={customFieldSettingLabels.target} htmlFor={id}>
      <ChoiceField<EntitySlug> id={id} label={customFieldSettingLabels.target} value={value} choices={targetChoices} onSave={onSave} />
    </SettingRow>
  );
}
