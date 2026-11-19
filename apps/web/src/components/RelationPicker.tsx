import { type EntityType, entityTitle, copy } from "@nextrole/shared";
import { type ReactElement, useState } from "react";
import { loadFailure } from "../api/query-client";
import { type RecordHit, useRecordSearch } from "../search/api";
import { HitRow, hitValue } from "../search/HitRow";
import { inputName } from "./native-input";
import { PickerSearch } from "./picker/PickerSearch";
import { PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerList, PickerLoading, PickerMore, PickerNoneItem, PickerRetry, pickerItem } from "./picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "./picker/PickerSurface";

interface RelationPickerProps {
  types: readonly EntityType[];
  label: string;
  exclude?: readonly string[];
  // A single picker's value: checked, and highlighted when the picker opens.
  current?: string;
  trigger: ReactElement;
  onPick: (hit: RecordHit) => void;
  // Only with a single type: the new record's type is that one.
  onCreate?: (title: string) => void;
  // A single picker that may be empty: a None row clears it.
  onClear?: () => void;
}

export function RelationPicker({ types, label, exclude = [], current, trigger, onPick, onCreate, onClear }: RelationPickerProps) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();

  return (
    <PickerSurface open={open} onOpenChange={setOpen} title={label} trigger={trigger} slot="relation-picker" className="w-relation-picker">
      {() => <RelationMenu types={types} label={label} exclude={exclude} current={current} touch={touch} onPick={onPick} onCreate={onCreate} onClear={onClear} close={() => setOpen(false)} />}
    </PickerSurface>
  );
}

interface RelationMenuProps extends Omit<RelationPickerProps, "trigger"> {
  touch: boolean;
  close: () => void;
}

function RelationMenu({ types, label, exclude = [], current, touch, onPick, onCreate, onClear, close }: RelationMenuProps) {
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
    !allHits.some((hit) => entityTitle(typeOf(hit), hit.record).toLowerCase() === typed.toLowerCase());

  const failure = loadFailure(found);
  const more = found.current && found.hasNextPage;
  const none = onClear !== undefined && search === "";
  const values = [...(none ? ["none"] : []), ...hits.map(hitValue), ...(more ? ["more"] : []), ...(canCreate ? ["create"] : []), ...(failure ? ["retry"] : [])];
  // Hits arrive after the search changes, so cmdk's own highlight can sit on a row that is gone and Enter does nothing.
  const currentHit = hits.find((hit) => hit.record.id === current);
  const highlighted = values.includes(active) ? active : ((currentHit && hitValue(currentHit)) ?? values[0] ?? "");

  function pick(hit: RecordHit) {
    onPick(hit);
    close();
  }

  function clear() {
    onClear?.();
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
        placeholder={createType ? copy.common.components.relationPicker.searchOrCreate(createType.labels.sentence.one) : copy.common.search}
      />
      {failure && <PickerError error={failure} fallback={copy.common.components.relationPicker.searchError} />}
      <PickerList label={label} touch={touch}>
        {!canCreate && found.current && <PickerEmpty />}
        {hits.length === 0 && !found.current && !failure && <PickerLoading label={copy.common.components.relationPicker.searching} />}
        {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
        {none && <PickerNoneItem touch={touch} checked={current === undefined} onSelect={clear} />}
        {hits.map((hit) => (
          <HitRow
            key={hitValue(hit)}
            value={hitValue(hit)}
            type={typeOf(hit)}
            mixed={types.length > 1}
            record={hit.record}
            checked={current === undefined ? undefined : hit.record.id === current}
            className={item}
            onSelect={() => pick(hit)}
          />
        ))}
        {more && (
          <PickerMore
            touch={touch}
            loading={found.isFetchingNextPage}
            onMore={() => {
              if (!found.isFetchingNextPage) void found.fetchNextPage();
            }}
          />
        )}
        {canCreate && createType && <PickerCreateItem label={copy.common.components.relationPicker.create(createType.labels.sentence.one, typed)} touch={touch} onSelect={create} />}
      </PickerList>
    </PickerCommand>
  );
}
