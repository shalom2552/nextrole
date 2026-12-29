import { copy, type EntityType, linkableTypeOf, linkableTypes, type RecordHit, type RelatedRecord, readRecordLinks } from "@nextrole/shared";
import { useState } from "react";
import { AddButton } from "../../components/AddButton";
import { RelationPicker } from "../../components/RelationPicker";
import { useRelatedRecord } from "../use-record-identity";
import type { FieldControl } from "./controls";
import { RecordChip } from "./record-chip";

export const RecordLinksControl: FieldControl<"recordLinks"> = ({ id, field, value, related, onRelated, invalid, describedBy, recordId, onChange }) => {
  const toRelated = useRelatedRecord();
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const known = { ...related, ...picked };
  const links = readRecordLinks(value).flatMap((link) => {
    const type = linkableTypeOf(link.type);
    return type ? [{ type, id: link.id }] : [];
  });
  const refs = links.map((link) => ({ type: link.type.slug, id: link.id }));

  function pick(hit: RecordHit) {
    const type = linkableTypeOf(hit.type) as EntityType;
    const record = toRelated(type, hit.record);
    setPicked((current) => ({ ...current, [record.id]: record }));
    onRelated?.(record);
    onChange([...refs, { type: type.slug, id: record.id }]);
  }

  return (
    <fieldset id={id} aria-label={field.label} aria-describedby={describedBy} className="flex min-w-0 flex-wrap items-center gap-inline">
      {links.map((link) => (
        <RecordChip key={link.id} type={link.type} id={link.id} name={known[link.id]?.oneLine ?? ""} icon onRemove={() => onChange(refs.filter((other) => other.id !== link.id))} />
      ))}
      <RelationPicker
        types={linkableTypes}
        label={field.label}
        exclude={[...refs.map((link) => link.id), ...(recordId ? [recordId] : [])]}
        onPick={pick}
        trigger={<AddButton iconOnly={links.length > 0} aria-label={copy.records.relation.addLink} aria-invalid={invalid || undefined} />}
      />
    </fieldset>
  );
};
