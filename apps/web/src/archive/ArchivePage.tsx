import { copy, type EntityRecord, type EntityType, type RecordIdentity, readDate, shownTypes } from "@nextrole/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArchiveIcon, ArchiveRestoreIcon, SquareCheckIcon } from "lucide-react";
import { type ComponentProps, memo, type ReactNode, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { allLoaded, loadFailure } from "../api/query-client";
import { EmptyState } from "../components/EmptyState";
import { useFocusHandoff } from "../components/focus-handoff";
import { IconButton } from "../components/IconButton";
import { LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import type { PageNavItem } from "../components/PageNav";
import { ActionRow } from "../components/page-parts";
import { RowsCard } from "../components/RowsCard";
import { TabPages } from "../components/TabPages";
import { type ArchiveTarget, useArchiveCounts, useArchivedList, useArchiveEntity } from "../entities/api";
import { useResolvedType } from "../custom-fields/api";
import { OptionSources } from "../entities/fields/cells";
import { SubtitleCell } from "../entities/SubtitleCell";
import { useRecordIdentity } from "../entities/use-record-identity";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { type RowPlace, samePlace, type TimelineItem, TimelineRows } from "../components/TimelineRows";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { BulkBar } from "../lists/bulk/BulkBar";
import { restoreAction } from "../lists/bulk/ArchiveAction";
import { deleteAction } from "../lists/bulk/DeleteAction";
import { RowBox, type RowPicking, type RowSelection, SelectAllBox, useRowSelection } from "../lists/bulk/row-selection";
import { optionSourceOf } from "../lists/entity-columns";
import { useTypeOptions } from "../lists/use-list-data";
import { useListDefinitionOf } from "../option-lists/api";
import { useOptionColors } from "../option-lists/colors";

const words = copy.records.archive;

export const archivePagePath = "/archive";
export const archivedPath = (type: EntityType) => `${archivePagePath}/${type.slug}`;

const previews = new Map(shownTypes.map((each) => [each.slug, () => <ArchivedPreview type={each} />]));

export function ArchivePage({ type }: { type: EntityType }) {
  const counts = useArchiveCounts().data;
  const tabs = useMemo<PageNavItem[]>(
    () => shownTypes.map((each) => ({ label: each.labels.title.many, to: archivedPath(each), count: counts?.[each.slug], content: previews.get(each.slug) })),
    [counts],
  );
  return (
    <Page title={words.title} layout="collection">
      <ArchivedTab type={type} tabs={tabs} />
    </Page>
  );
}

interface TabStripProps {
  type: EntityType;
  segmented: ReactNode;
  phone: boolean;
  selection: RowSelection<EntityRecord>;
  disabled: boolean;
  empty: boolean;
}

function TabStrip({ type, segmented, phone, selection, disabled, empty }: TabStripProps) {
  return (
    <div className={cn("flex flex-col gap-list-toolbar-rows px-edge py-list-toolbar-y", phone && "sticky top-bar-clear z-10 bg-background")}>
      <ActionRow data-fill-row="" data-select-scope="">
        {!selection.touch && (
          <div className={cn("flex shrink-0 items-center ps-card", empty && "invisible")}>
            <SelectAllBox selection={selection} disabled={disabled || empty} />
          </div>
        )}
        {segmented}
        {selection.touch && !empty && (
          <div className="flex shrink-0">
            <IconButton label={copy.lists.bulk.select(type.labels.title.many)} icon={SquareCheckIcon} variant="outline" size="icon" disabled={disabled} onClick={selection.start} />
          </div>
        )}
      </ActionRow>
    </div>
  );
}

function useRowsData(type: EntityType, list: UseQueryResult<EntityRecord[]>) {
  const { type: resolved, fields } = useResolvedType(type);
  const { options, lists } = useTypeOptions(resolved);
  const definitionOf = useListDefinitionOf();
  const colorOf = useOptionColors();
  const source = useMemo(() => optionSourceOf(options, definitionOf, colorOf), [options, definitionOf, colorOf]);
  const identify = useRecordIdentity();
  const loaded = allLoaded<unknown>([list, fields, ...lists]);
  return { type: resolved, identify: loaded.data === undefined ? undefined : identify, failure: loadFailure(loaded), retry: loaded.refetch, source };
}

type Identify = (type: EntityType, record: EntityRecord) => RecordIdentity;

interface RowsBodyProps {
  type: EntityType;
  data: ReturnType<typeof useRowsData>;
  records: readonly EntityRecord[] | undefined;
  none: { title: string; description: string };
  renderRow: (record: EntityRecord, place: RowPlace, identify: Identify) => ReactNode;
}

function RowsBody({ type, data, records, none, renderRow }: RowsBodyProps) {
  const { identify } = data;
  const items = useMemo(() => (records ?? []).map((record): TimelineItem => ({ kind: "row", row: record })), [records]);
  if (data.failure) return <LoadError title={copy.common.loadError(type.labels.title.many)} error={data.failure} onRetry={() => void data.retry()} />;
  if (!identify || !records) {
    return (
      <div className="px-edge">
        <LoadingBlock size="list" />
      </div>
    );
  }
  if (records.length === 0) return <EmptyState icon={ArchiveIcon} {...none} />;
  return (
    <div className="px-edge pb-edge">
      <OptionSources value={data.source}>
        <RowsCard>
          <TimelineRows items={items} rowShape={rowShape} rowKey={recordId} renderRow={(record, place) => renderRow(record, place, identify)} />
        </RowsCard>
      </OptionSources>
    </div>
  );
}

const rowShape = () => "archive";
const recordId = (record: EntityRecord) => record.id;

const newestArchivedFirst = (a: EntityRecord, b: EntityRecord) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "");

function useArchived(type: EntityType) {
  const list = useArchivedList(type);
  const data = useRowsData(type, list);
  const records = useMemo(() => list.data?.toSorted(newestArchivedFirst), [list.data]);
  const ids = useMemo(() => records?.map((record) => record.id), [records]);
  const { identify } = data;
  const name = useMemo(() => (record: EntityRecord) => identify?.(type, record).oneLine ?? "", [identify, type]);
  const selection = useRowSelection(identify ? ids : undefined, type.slug, name);
  return { data, records, selection };
}

type Archived = ReturnType<typeof useArchived>;
type Restore = ReturnType<typeof useArchiveRow>;

function ArchivedRows({ type, archived: { data, records, selection }, restore }: { type: EntityType; archived: Archived; restore: Restore }) {
  const phone = useBelow("md");
  const today = useToday();
  return (
    <RowsBody
      type={type}
      data={data}
      records={records}
      none={{ title: words.none(type.labels), description: words.noneBody(type.labels) }}
      renderRow={(record, place, identify) => (
        <ArchivedRow
          key={record.id}
          type={type}
          record={record}
          identify={identify}
          phone={phone}
          today={today}
          place={place}
          busy={restore.busyId === record.id}
          onRestore={restore.run}
          picking={selection.picking}
          selected={selection.has(record.id)}
          boxed={!selection.touch || selection.active}
        />
      )}
    />
  );
}

const stillRows: Restore = { run: () => undefined, busyId: undefined };

function ArchivedPreview({ type }: { type: EntityType }) {
  return <ArchivedRows type={type} archived={useArchived(type)} restore={stillRows} />;
}

function ArchivedTab({ type, tabs }: { type: EntityType; tabs: readonly PageNavItem[] }) {
  const archived = useArchived(type);
  const { data, records, selection } = archived;
  const restore = useArchiveRow(type, records);
  const picked = useMemo(() => {
    const byId = new Map(records?.map((record) => [record.id, record]));
    return selection.ids.flatMap((id) => byId.get(id) ?? []);
  }, [records, selection.ids]);
  return (
    <div data-quiet-boxes="" data-picking={selection.active || undefined} className="flex flex-1 flex-col">
      <TabPages
        label={words.sectionsLabel}
        items={tabs}
        beside="bottom-0 flex flex-col"
        ready={records !== undefined && data.identify !== undefined}
        className="flex flex-1 flex-col"
        strip={(segmented, phone) => <TabStrip type={type} segmented={segmented} phone={phone} selection={selection} disabled={!data.identify} empty={!records?.length} />}
      >
        <ArchivedRows type={type} archived={archived} restore={restore} />
      </TabPages>
      <BulkBar type={data.type} records={picked} total={records?.length ?? 0} selection={selection} actions={archiveActions} />
    </div>
  );
}

const archiveActions = [restoreAction, deleteAction];

const rowSelector = (id: string) => `[data-archive-row="${CSS.escape(id)}"]`;

function useArchiveRow(type: EntityType, records: readonly EntityRecord[] | undefined) {
  const write = useArchiveEntity(type, false);
  const keys = useMemo(() => (records ?? []).map((record) => record.id), [records]);
  const handoff = useFocusHandoff({
    keys,
    itemOf: (id) => document.querySelector(rowSelector(id)),
    targetIn: (row) => row.querySelector<HTMLElement>("[data-row-action]"),
    fallback: () => document.querySelector<HTMLElement>(`[data-slot="segmented-nav"] [aria-current="page"]`),
  });
  const { mutateAsync } = write;
  const run = useCallback(
    (target: ArchiveTarget) => {
      handoff.hand(target.id);
      mutateAsync(target).catch(() => handoff.cancel());
    },
    [handoff, mutateAsync],
  );
  return { run, busyId: write.isPending ? write.variables?.id : undefined };
}

const placed = (id: string, { index, position, total }: RowPlace, selected: boolean) =>
  ({ "data-archive-row": id, "data-index": index, "data-state": selected ? "selected" : undefined, "aria-setsize": total, "aria-posinset": position }) as ComponentProps<"li">;

interface RestoreButtonProps {
  label: string;
  phone: boolean;
  busy: boolean;
  onClick: () => void;
}

function RestoreButton({ label, phone, busy, onClick }: RestoreButtonProps) {
  const press = () => {
    if (!busy) onClick();
  };
  if (phone)
    return <IconButton label={label} tooltip={copy.common.restore} icon={ArchiveRestoreIcon} tone="default" data-edge="end" data-row-action="" aria-disabled={busy || undefined} onClick={press} />;
  return (
    <Button variant="ghost" size="sm" aria-label={label} data-row-action="" aria-disabled={busy || undefined} onClick={press}>
      <ArchiveRestoreIcon />
      {copy.common.restore}
    </Button>
  );
}

interface ArchivedRowProps {
  type: EntityType;
  record: EntityRecord;
  identify: Identify;
  phone: boolean;
  today: string;
  place: RowPlace;
  busy: boolean;
  onRestore: (target: ArchiveTarget) => void;
  picking: RowPicking<EntityRecord>;
  selected: boolean;
  boxed: boolean;
}

const ArchivedRow = memo(function ArchivedRow({ type, record, identify, phone, today, place, busy, onRestore, picking, selected, boxed }: ArchivedRowProps) {
  const { title, subtitle, oneLine } = identify(type, record);
  return (
    <LinkedRecordRow
      type={type}
      id={record.id}
      title={title}
      subtitle={subtitle ? <SubtitleCell subtitle={subtitle} values={record.values} today={today} /> : undefined}
      note={record.archivedAt ? copy.records.archived.on(readDate(record.archivedAt, today, { near: copy.common.near })) : undefined}
      actions={<RestoreButton label={words.restoreRow(oneLine)} phone={phone} busy={busy} onClick={() => onRestore({ id: record.id, name: oneLine })} />}
      lead={boxed && <RowBox picking={picking} row={record} id={record.id} checked={selected} />}
      inCard
      ref={place.measure}
      item={{ ...placed(record.id, place, selected), ...picking.press(record.id) }}
    />
  );
}, samePlace);
