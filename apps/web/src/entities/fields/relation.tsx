import { copy, type EntityType, entityTypeOf, namedByText, type RelatedRecord } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ExternalLinkIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AddButton } from "../../components/AddButton";
import { IconButton } from "../../components/IconButton";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { RelationPicker } from "../../components/RelationPicker";
import { showErrorToast } from "../../undo/undo";
import { colorStyle } from "../../option-lists/OptionBadge";
import type { RecordHit } from "../../search/api";
import { useCreateEntity } from "../api";
import { recordPath } from "../paths";
import { useRelatedRecord } from "../use-record-identity";
import type { FieldControl } from "./controls";
import { idsOf } from "./equals";

const targetOf = (slug: string) => entityTypeOf(slug) as EntityType;

export const RelationControl: FieldControl<"relation"> = ({ id, field, value, related, placeholder, describedBy, required, recordId, onChange }) => {
  const target = targetOf(field.target);
  // A record never points at itself (Referred by on its own person); ids are unique across types, so any record's goes.
  const self = recordId ? [recordId] : [];
  const create = useCreateEntity(target);
  const toRelated = useRelatedRecord();
  // A record picked here is not in `related` until the save comes back.
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const known = { ...related, ...picked };
  const ids = idsOf(value);
  const nameOf = (recordId: string) => known[recordId]?.oneLine ?? "";

  function take(record: RelatedRecord) {
    setPicked((current) => ({ ...current, [record.id]: record }));
    onChange(field.several ? [...ids, record.id] : record.id);
  }

  function pick(hit: RecordHit) {
    if (!field.several && hit.record.id === ids[0]) return;
    take(toRelated(target, hit.record));
  }

  async function createNamed(title: string) {
    try {
      const { data } = await create.mutateAsync({ [target.titleField]: title });
      take(toRelated(target, data));
    } catch (error) {
      showErrorToast(error, copy.records.relation.createError(target.labels));
    }
  }
  const onCreate = namedByText(target) ? (title: string) => void createNamed(title) : undefined;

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
            <PickerTrigger
              id={id}
              aria-label={field.label}
              aria-describedby={describedBy}
              text={name}
              placeholder={placeholder ?? copy.records.relation.setPlaceholder(field.label)}
              loading={current !== undefined && name === ""}
            />
          }
        />
        {current && <IconButton label={copy.records.relation.open(name)} tooltip={copy.common.open} icon={ExternalLinkIcon} to={recordPath(target, current)} />}
      </div>
    );
  }

  return (
    <fieldset id={id} aria-label={field.label} aria-describedby={describedBy} className="flex min-w-0 flex-wrap items-center gap-inline">
      {ids.map((recordId) => (
        <span
          key={recordId}
          data-slot="relation-chip"
          style={colorStyle(undefined)}
          className="inline-flex h-chip max-w-full items-center gap-inline rounded-chip bg-option-tint pl-chip-x text-chip text-option-ink"
        >
          <Link to={recordPath(target, recordId)} title={nameOf(recordId)} className="flex min-w-0 items-center self-stretch hover:underline">
            <span className="truncate">{nameOf(recordId)}</span>
          </Link>
          {/* As tall as the chip, so the tap meant for the name never lands on it, and no wider. */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-chip shrink-0 text-option-ink"
            aria-label={copy.records.relation.remove(nameOf(recordId))}
            data-hit-area="none"
            onClick={() => onChange(ids.filter((other) => other !== recordId))}
          >
            <XIcon />
          </Button>
        </span>
      ))}
      <RelationPicker
        types={[target]}
        label={field.label}
        exclude={[...ids, ...self]}
        onPick={pick}
        onCreate={onCreate}
        trigger={<AddButton />}
      />
    </fieldset>
  );
};
