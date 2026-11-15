import { type EntityType, entityTitle, entityTypeOf, type RelatedRecord } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AddButton } from "../../components/AddButton";
import { IconButton } from "../../components/IconButton";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { RelationPicker } from "../../components/RelationPicker";
import { BadgeLine, colorStyle } from "../../option-lists/OptionBadge";
import type { RecordHit } from "../../search/api";
import { recordPath } from "../paths";
import type { FieldCell } from "./cells";
import type { FieldControl } from "./controls";
import { idsOf } from "./equals";

const targetOf = (slug: string) => entityTypeOf(slug) as EntityType;

export const RelationControl: FieldControl<"relation"> = ({ id, field, value, related, describedBy, onChange }) => {
  const target = targetOf(field.target);
  // A record picked here is not in `related` until the save comes back.
  const [picked, setPicked] = useState<Record<string, RelatedRecord>>({});
  const titles = { ...related, ...picked };
  const ids = idsOf(value);
  const titleOf = (recordId: string) => titles[recordId]?.title ?? "";

  function pick(hit: RecordHit) {
    setPicked((current) => ({ ...current, [hit.record.id]: { id: hit.record.id, title: entityTitle(target, hit.record.values) } }));
    onChange(field.several ? [...ids, hit.record.id] : hit.record.id);
  }

  if (!field.several) {
    const current = ids[0];
    const title = current ? titleOf(current) : "";
    return (
      <div className="flex min-w-0 items-center gap-inline">
        <RelationPicker
          types={[target]}
          label={field.label}
          exclude={ids}
          onPick={pick}
          trigger={<PickerTrigger id={id} aria-label={field.label} aria-describedby={describedBy} text={title} placeholder={`Set ${field.label.toLowerCase()}`} />}
        />
        {current && (
          <>
            <IconButton label={`Open ${title}`} tooltip="Open" icon={ArrowUpRightIcon} to={recordPath(target, current)} />
            <IconButton label={`Clear ${field.label}`} tooltip="Clear" icon={XIcon} onClick={() => onChange(null)} />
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
        trigger={<AddButton />}
      />
    </fieldset>
  );
};

export const RelationCell: FieldCell<"relation"> = ({ value, related, plain }) => {
  const records = idsOf(value).flatMap((id) => (related?.[id] ? [related[id]] : []));
  if (records.length === 0) return null;
  const joined = records.map((record) => record.title).join(", ");
  if (plain || records.length === 1) return <span title={joined}>{joined}</span>;
  return <BadgeLine items={records.map((record) => ({ id: record.id, name: record.title, hex: undefined }))} />;
};
