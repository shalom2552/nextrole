import { type EntityType, entityTitle, entityTypes, type RelatedRecord } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { OverflowList } from "../../components/OverflowList";
import { RelationPicker } from "../../components/RelationPicker";
import { colorStyle, OptionBadge } from "../../option-lists/OptionBadge";
import type { RecordHit } from "../../search/api";
import { recordPath } from "../paths";
import type { FieldCell } from "./cells";
import type { FieldControl } from "./controls";

const idsOf = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
};

// A single and a several relation both compare as the set of record ids they hold.
export function sameRecords(a: unknown, b: unknown): boolean {
  const left = idsOf(a);
  const right = idsOf(b);
  return left.length === right.length && left.every((id) => right.includes(id));
}

const targetOf = (slug: string) => entityTypes.find((type) => type.slug === slug) as EntityType;

const trigger =
  "flex h-picker w-full min-w-0 items-center justify-between gap-icon-label rounded-item border border-input bg-background px-picker-x text-left text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-tint";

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
          trigger={
            <button type="button" id={id} aria-label={field.label} aria-describedby={describedBy} title={title || undefined} className={trigger}>
              <span className={cn("min-w-0 truncate", !title && "text-faint")}>{title || `Set ${field.label}`}</span>
              <ChevronDownIcon className="size-picker-chevron shrink-0" />
            </button>
          }
        />
        {current && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground">
                  <Link to={recordPath(target, current)} aria-label={`Open ${title}`}>
                    <ArrowUpRightIcon />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground" aria-label={`Clear ${field.label}`} onClick={() => onChange(null)}>
                  <XIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Clear</TooltipContent>
            </Tooltip>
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
          className="inline-flex h-chip max-w-full items-center rounded-chip bg-option-tint pr-1 pl-chip-x text-chip text-option-ink"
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
        trigger={
          <Button variant="outline" size="sm" className="border-dashed text-muted-foreground">
            <PlusIcon />
            Add
          </Button>
        }
      />
    </fieldset>
  );
};

export const RelationCell: FieldCell<"relation"> = ({ value, related, plain }) => {
  const records = idsOf(value).flatMap((id) => (related?.[id] ? [related[id]] : []));
  if (records.length === 0) return null;
  const joined = records.map((record) => record.title).join(", ");
  if (plain || records.length === 1) return <span title={joined}>{joined}</span>;
  return (
    <OverflowList
      items={records}
      getKey={(record) => record.id}
      renderItem={(record) => <OptionBadge name={record.title} hex={undefined} />}
      renderMore={(hidden) => (
        <Tooltip>
          <TooltipTrigger asChild>
            <OptionBadge name={`+${hidden.length}`} hex={undefined} />
          </TooltipTrigger>
          <TooltipContent>{hidden.map((record) => record.title).join(", ")}</TooltipContent>
        </Tooltip>
      )}
    />
  );
};
