import { type EntityType, entityTitle, entityTypeOf, type RelatedRecord, titleFieldOf } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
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
import type { FieldControl } from "./controls";
import { idsOf } from "./equals";

const targetOf = (slug: string) => entityTypeOf(slug) as EntityType;

// A record is made from a picker's search only where its title is typed text: one named by a relation has none to type.
const namedByText = (type: EntityType) => titleFieldOf(type)?.kind === "text";

export const RelationControl: FieldControl<"relation"> = ({ id, field, value, related, placeholder, describedBy, required, onChange }) => {
  const target = targetOf(field.target);
  const create = useCreateEntity(target);
  // A record picked here is not in `related` until the save comes back.
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const titles = { ...related, ...picked };
  const ids = idsOf(value);
  const titleOf = (recordId: string) => titles[recordId]?.title ?? "";

  function take(record: RelatedRecord) {
    setPicked((current) => ({ ...current, [record.id]: record }));
    onChange(field.several ? [...ids, record.id] : record.id);
  }

  const pick = (hit: RecordHit) => take({ id: hit.record.id, title: entityTitle(target, hit.record) });

  async function createNamed(title: string) {
    try {
      const { data } = await create.mutateAsync({ [target.titleField]: title });
      take({ id: data.id, title: entityTitle(target, data) });
    } catch (error) {
      showErrorToast(error, `Couldn't create the ${target.labels.singular.toLowerCase()}.`);
    }
  }
  const onCreate = namedByText(target) ? (title: string) => void createNamed(title) : undefined;

  if (!field.several) {
    const current = ids[0];
    const title = current ? titleOf(current) : "";
    return (
      <div data-slot="relation-input" className="flex min-w-0 items-center gap-inline">
        <RelationPicker
          types={[target]}
          label={field.label}
          exclude={ids}
          onPick={pick}
          onCreate={onCreate}
          trigger={
            <PickerTrigger
              id={id}
              aria-label={field.label}
              aria-describedby={describedBy}
              text={title}
              placeholder={placeholder ?? `Set ${field.label.toLowerCase()}`}
              loading={current !== undefined && title === ""}
            />
          }
        />
        {current && (
          <>
            <IconButton label={`Open ${title}`} tooltip="Open" icon={ArrowUpRightIcon} to={recordPath(target, current)} />
            {!required && <IconButton label={`Clear ${field.label}`} tooltip="Clear" icon={XIcon} onClick={() => onChange(null)} />}
          </>
        )}
      </div>
    );
  }

  return (
    <fieldset id={id} aria-label={field.label} aria-describedby={describedBy} className="flex min-w-0 flex-wrap items-center gap-inline">
      {ids.map((recordId) => (
        <span
          key={recordId}
          style={colorStyle(undefined)}
          className="inline-flex h-chip max-w-full items-center rounded-chip bg-option-tint pr-inline pl-chip-x text-chip text-option-ink"
        >
          <Link to={recordPath(target, recordId)} title={titleOf(recordId)} className="min-w-0 truncate hover:underline">
            {titleOf(recordId)}
          </Link>
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-icon shrink-0 text-option-ink"
            aria-label={`Remove ${titleOf(recordId)}`}
            data-chip-remove=""
            onClick={() => onChange(ids.filter((other) => other !== recordId))}
          >
            <XIcon />
          </Button>
        </span>
      ))}
      <RelationPicker
        types={[target]}
        label={field.label}
        exclude={ids}
        onPick={pick}
        onCreate={onCreate}
        trigger={<AddButton />}
      />
    </fieldset>
  );
};
