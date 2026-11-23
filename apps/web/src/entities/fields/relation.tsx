import { copy, type EntityType, entityTypeOf, namedByText, type RelatedRecord } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ExternalLinkIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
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

export const RelationControl: FieldControl<"relation"> = ({ id, field, value, related, placeholder, invalid, describedBy, required, recordId, onChange }) => {
  const target = targetOf(field.target);
  const self = recordId ? [recordId] : [];
  const create = useCreateEntity(target);
  const toRelated = useRelatedRecord();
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
      showErrorToast(error, copy.records.relation.createError(title));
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
              placeholder={placeholder ?? copy.common.none}
              loading={current !== undefined && name === ""}
            />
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
        <span
          key={recordId}
          data-slot="relation-chip"
          style={colorStyle(undefined)}
          className={cn("inline-flex h-chip max-w-full items-center gap-inline rounded-chip bg-option-tint pl-chip-x text-chip text-option-ink", !removable && "pr-chip-x")}
        >
          <Link to={recordPath(target, recordId)} title={nameOf(recordId)} className="flex min-w-0 items-center self-stretch hover:underline">
            <span className="truncate">{nameOf(recordId)}</span>
          </Link>
          {removable && (
            <IconButton
              label={copy.records.relation.remove(nameOf(recordId))}
              tooltip={copy.common.remove}
              icon={XIcon}
              tone="default"
              className="size-chip text-option-ink"
              data-hit-area="none"
              onClick={(event) => {
                event.currentTarget.closest("fieldset")?.querySelector<HTMLElement>("[data-add-chip]")?.focus();
                onChange(ids.filter((other) => other !== recordId));
              }}
            />
          )}
        </span>
      ))}
      <RelationPicker
        types={[target]}
        label={field.label}
        exclude={[...ids, ...self]}
        onPick={pick}
        onCreate={onCreate}
        trigger={<AddButton aria-label={copy.records.relation.add(target.labels)} aria-invalid={invalid || undefined} />}
      />
    </fieldset>
  );
};
