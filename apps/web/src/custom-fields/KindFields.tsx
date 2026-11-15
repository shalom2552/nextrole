import { customFieldKinds, type EntitySlug, type EntityType, linkableTypes } from "@jobtracker/shared";
import { useId } from "react";
import { SettingRow } from "../components/SettingRow";
import { ChoiceField } from "./ChoiceField";
import { customFieldKindLabels } from "./kind-labels";

export const kindChoices = customFieldKinds.map((kind) => ({ value: kind, label: customFieldKindLabels[kind] }));

const targetChoices = linkableTypes.map((type) => ({ value: type.slug as EntitySlug, label: type.labels.plural }));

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
    <SettingRow label="Links to" htmlFor={id}>
      <ChoiceField<EntitySlug> id={id} label="Links to" value={value} choices={targetChoices} onSave={onSave} />
    </SettingRow>
  );
}
