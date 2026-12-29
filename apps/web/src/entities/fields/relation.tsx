import { copy, type EntityType, entityTypeOf, idsOf, namedByText, type RecordHit, type RelatedRecord } from "@nextrole/shared";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { AddButton } from "../../components/AddButton";
import { IconButton } from "../../components/IconButton";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { RelationPicker } from "../../components/RelationPicker";
import { showErrorToast } from "../../undo/undo";
import { useCreateEntity } from "../api";
import { recordPath } from "../paths";
import { useRelatedRecord } from "../use-record-identity";
import type { FieldControl } from "./controls";
import { RecordChip } from "./record-chip";

const targetOf = (slug: string) => entityTypeOf(slug) as EntityType;

export function useCreateRelated(target: EntityType, toRelated: ReturnType<typeof useRelatedRecord>, onCreated: (record: RelatedRecord) => void) {
  const create = useCreateEntity(target);
  if (!namedByText(target)) return undefined;
  return (title: string) => {
    void create
      .mutateAsync({ [target.titleField]: title })
      .then(({ data }) => onCreated(toRelated(target, data)))
      .catch((error: unknown) => showErrorToast(error, copy.records.relation.createError(title)));
  };
}

export const RelationControl: FieldControl<"relation"> = ({ id, field, value, related, onRelated, placeholder, invalid, describedBy, required, recordId, onChange }) => {
  const target = targetOf(field.target);
  const self = recordId ? [recordId] : [];
  const toRelated = useRelatedRecord();
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const known = { ...related, ...picked };
  const ids = idsOf(value);
  const nameOf = (recordId: string) => known[recordId]?.oneLine ?? "";

  function take(record: RelatedRecord) {
    setPicked((current) => ({ ...current, [record.id]: record }));
    onRelated?.(record);
    onChange(field.several ? [...ids, record.id] : record.id);
  }

  function pick(hit: RecordHit) {
    if (!field.several && hit.record.id === ids[0]) return;
    take(toRelated(target, hit.record));
  }

  const onCreate = useCreateRelated(target, toRelated, take);

  if (!field.several) {
    const current = ids[0];
    const name = current ? nameOf(current) : "";
    return (
      <div data-slot="relation-input" className="flex min-w-0 items-center gap-inline">
        <RelationPicker
          types={[target]}
          label={field.label}
          current={current}
          exclude={self}
          onPick={pick}
          onCreate={onCreate}
          onClear={required ? undefined : () => onChange(null)}
          trigger={
            <PickerTrigger id={id} aria-label={field.label} aria-describedby={describedBy} text={name} placeholder={placeholder ?? copy.common.none} loading={current !== undefined && name === ""} />
          }
        />
        {current && <IconButton label={copy.records.relation.open(name)} tooltip={copy.common.open} icon={ExternalLinkIcon} to={recordPath(target, current)} />}
      </div>
    );
  }

  const removable = !(required && ids.length === 1);
  return (
    <fieldset id={id} aria-label={field.label} aria-describedby={describedBy} className="flex min-w-0 flex-wrap items-center gap-inline">
      {ids.map((recordId) => (
        <RecordChip key={recordId} type={target} id={recordId} name={nameOf(recordId)} onRemove={removable ? () => onChange(ids.filter((other) => other !== recordId)) : undefined} />
      ))}
      <RelationPicker
        types={[target]}
        label={field.label}
        exclude={[...ids, ...self]}
        onPick={pick}
        onCreate={onCreate}
        trigger={<AddButton iconOnly={ids.length > 0} aria-label={copy.records.relation.add(target.labels)} aria-invalid={invalid || undefined} />}
      />
    </fieldset>
  );
};
