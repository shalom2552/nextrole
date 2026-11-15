import { type EntityRecord, type EntityType, entityTitle, recordSubtitle } from "@jobtracker/shared";
import { type ReactElement, useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { webKindPart } from "../entities/fields/kinds";
import { entityIcon } from "../entities/look";
import { type RecordHit, useRecordSearch } from "../search/api";
import { inputName } from "./native-input";
import { PickerSearch } from "./picker/PickerSearch";
import { PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerList, PickerLoading, pickerItem } from "./picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "./picker/PickerSurface";

interface RelationPickerProps {
  types: readonly EntityType[];
  label: string;
  exclude?: readonly string[];
  trigger: ReactElement;
  onPick: (hit: RecordHit) => void;
  // Only with a single type: the new record's type is that one.
  onCreate?: (title: string) => void;
}

export function RelationPicker({ types, label, exclude = [], trigger, onPick, onCreate }: RelationPickerProps) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();

  return (
    <PickerSurface open={open} onOpenChange={setOpen} title={label} trigger={trigger} slot="relation-picker" className="w-relation-picker">
      {() => <RelationMenu types={types} label={label} exclude={exclude} touch={touch} onPick={onPick} onCreate={onCreate} close={() => setOpen(false)} />}
    </PickerSurface>
  );
}

interface RelationMenuProps extends Omit<RelationPickerProps, "trigger"> {
  touch: boolean;
  close: () => void;
}

function RelationMenu({ types, label, exclude = [], touch, onPick, onCreate, close }: RelationMenuProps) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("");
  const found = useRecordSearch({ q: search, types });
  const item = pickerItem(touch);

  const allHits = found.data ?? [];
  const hits = allHits.filter((hit) => !exclude.includes(hit.record.id));
  const typed = search.trim();
  const createType = onCreate && types.length === 1 ? types[0] : undefined;
  const typeOf = (hit: RecordHit) => types.find((type) => type.slug === hit.type) as EntityType;
  const canCreate =
    createType !== undefined &&
    typed !== "" &&
    found.current &&
    // Excluded hits count too: their title is taken.
    !allHits.some((hit) => entityTitle(typeOf(hit), hit.record.values).toLowerCase() === typed.toLowerCase());

  const hitValue = (hit: RecordHit) => `${hit.type}:${hit.record.id}`;
  const failed = found.isError && !found.isFetching;
  const values = [...hits.map(hitValue), ...(canCreate ? ["create"] : []), ...(failed ? ["retry"] : [])];
  // Hits arrive after the search changes, so cmdk's own highlight can sit on a row that is gone and Enter does nothing.
  const highlighted = values.includes(active) ? active : (values[0] ?? "");

  function pick(hit: RecordHit) {
    onPick(hit);
    close();
  }

  function create() {
    onCreate?.(typed);
    close();
  }

  return (
    <PickerCommand shouldFilter={false} value={highlighted} onValueChange={setActive}>
      <PickerSearch
        value={search}
        onValueChange={setSearch}
        name={inputName(types.map((type) => type.slug).join("-"), "search")}
        label={label}
        placeholder={createType ? `Search or create ${createType.labels.singular.toLowerCase()}` : "Search"}
        touch={touch}
      />
      <PickerList touch={touch}>
        {!canCreate && found.current && <PickerEmpty />}
        {hits.length === 0 && !found.current && !failed && <PickerLoading label="Searching…" />}
        {failed && <PickerError error={found.error} fallback="Couldn't search." touch={touch} onRetry={() => void found.refetch()} />}
        {hits.map((hit) => (
          <HitRow key={hitValue(hit)} value={hitValue(hit)} type={typeOf(hit)} record={hit.record} className={item} onSelect={() => pick(hit)} />
        ))}
        {canCreate && createType && <PickerCreateItem label={`Create ${createType.labels.singular.toLowerCase()} “${typed}”`} touch={touch} onSelect={create} />}
      </PickerList>
    </PickerCommand>
  );
}

interface HitRowProps {
  value: string;
  type: EntityType;
  record: EntityRecord;
  className: string;
  onSelect: () => void;
}

export function HitRow({ value, type, record, className, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const title = entityTitle(type, record.values);
  return (
    <CommandItem value={value} onSelect={onSelect} className={className}>
      <Icon className="size-icon opacity-menu-icon" aria-hidden />
      <span className="min-w-0 truncate" title={title}>
        {title}
      </span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        <Subtitle type={type} record={record} />
      </span>
    </CommandItem>
  );
}

function Subtitle({ type, record }: { type: EntityType; record: EntityRecord }) {
  const subtitle = recordSubtitle(type, record.values);
  const Cell = subtitle && webKindPart(subtitle.field).list?.Cell;
  if (!subtitle || !Cell) return type.labels.singular;
  return <Cell field={subtitle.field} value={subtitle.value} plain />;
}
