import { type EntityType, entityTitle, copy, type RecordHit } from "@nextrole/shared";
import { type ReactElement, useState } from "react";
import { canAdd, usePickerHighlight } from "./picker/picker-highlight";
import { loadFailure } from "../api/query-client";
import { useRecordSearch } from "../search/api";
import { HitRow, hitValue } from "../search/HitRow";
import { inputName } from "./native-input";
import { PickerSearch } from "./picker/PickerSearch";
import { PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerList, PickerLoading, PickerMore, PickerNoneItem, PickerRetry } from "./picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "./picker/PickerSurface";

interface RelationPickerProps {
  types: readonly EntityType[];
  label: string;
  exclude?: readonly string[];
  current?: string;
  trigger: ReactElement;
  onPick: (hit: RecordHit) => void;
  onCreate?: (title: string) => void;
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
  closeOnPick?: boolean;
}

export function RelationMenu({ types, label, exclude = [], current, touch, onPick, onCreate, onClear, close, closeOnPick = true }: RelationMenuProps) {
  const [search, setSearch] = useState("");
  const found = useRecordSearch({ q: search, types });

  const allHits = found.data ?? [];
  const hits = allHits.filter((hit) => !exclude.includes(hit.record.id));
  const typed = search.trim();
  const createType = onCreate && types.length === 1 ? types[0] : undefined;
  const typeOf = (hit: RecordHit) => types.find((type) => type.slug === hit.type) as EntityType;
  const canCreate =
    createType !== undefined &&
    found.current &&
    canAdd(
      typed,
      allHits.map((hit) => entityTitle(typeOf(hit), hit.record)),
    );

  const failure = loadFailure(found);
  const more = found.current && found.hasNextPage;
  const none = onClear !== undefined && search === "";
  const currentHit = hits.find((hit) => hit.record.id === current);
  const { highlighted, setActive } = usePickerHighlight({
    ids: hits.map(hitValue),
    waiting: !found.current,
    current: currentHit && hitValue(currentHit),
    none,
    more,
    canCreate,
    failure: failure !== null,
  });

  function pick(hit: RecordHit) {
    onPick(hit);
    if (closeOnPick) close();
    else setSearch("");
  }

  function clear() {
    onClear?.();
    close();
  }

  function create() {
    onCreate?.(typed);
    if (closeOnPick) close();
    else setSearch("");
  }

  return (
    <PickerCommand shouldFilter={false} value={highlighted} onValueChange={setActive}>
      <PickerSearch
        value={search}
        onValueChange={setSearch}
        name={inputName(types.map((type) => type.slug).join("-"), "search")}
        label={label}
        placeholder={createType ? copy.common.components.relationPicker.searchOrCreate : copy.common.search}
      />
      {failure && <PickerError error={failure} title={copy.common.components.relationPicker.searchError} />}
      <PickerList label={label} touch={touch}>
        {found.current && <PickerEmpty />}
        {!found.current && !failure && <PickerLoading label={copy.common.components.relationPicker.searching} />}
        {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
        {none && <PickerNoneItem touch={touch} checked={current === undefined} onSelect={clear} />}
        {hits.map((hit) => (
          <HitRow
            key={hitValue(hit)}
            value={hitValue(hit)}
            type={typeOf(hit)}
            mixed={types.length > 1}
            old={!found.current}
            record={hit.record}
            checked={current === undefined ? undefined : hit.record.id === current}
            touch={touch}
            onSelect={() => pick(hit)}
          />
        ))}
        {more && <PickerMore touch={touch} loading={found.isFetchingNextPage} onMore={() => void found.fetchNextPage()} />}
        {canCreate && createType && <PickerCreateItem label={copy.common.components.relationPicker.create(createType.labels.title.one, typed)} touch={touch} onSelect={create} />}
      </PickerList>
    </PickerCommand>
  );
}
