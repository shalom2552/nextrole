import { applicationStageField, applicationType, copy, type EntityRecord, type EntityType, entityTypes, type RecordIdentity, readDate } from "@nextrole/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArchiveIcon, ArchiveRestoreIcon, type LucideIcon } from "lucide-react";
import { type ComponentProps, memo, type ReactNode, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { allLoaded, loadFailure } from "../api/query-client";
import { ApplicationStage } from "../applications/ApplicationsSection";
import { EmptyState } from "../components/EmptyState";
import { IconButton } from "../components/IconButton";
import { LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import type { PageNavItem } from "../components/PageNav";
import { ActionRow } from "../components/page-parts";
import { RowsCard } from "../components/RowsCard";
import { SegmentedNav } from "../components/SegmentedNav";
import { type ArchiveTarget, useArchiveCounts, useArchivedList, useArchiveEntity, useArchiveFinished, useEntityList } from "../entities/api";
import { useResolvedType } from "../custom-fields/api";
import { OptionSources } from "../entities/fields/cells";
import { SubtitleCell } from "../entities/SubtitleCell";
import { useRecordIdentity } from "../entities/use-record-identity";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { type RowPlace, samePlace, type TimelineItem, TimelineRows } from "../interactions/TimelineRows";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { optionSourceOf } from "../lists/entity-columns";
import { useTypeOptions } from "../lists/use-list-data";
import { useListDefinitionOf } from "../option-lists/api";
import { useOptionColors } from "../option-lists/colors";
import { finishedApplications } from "./finished";

const words = copy.records.archive;

export const archivePagePath = "/archive";
export const finishedPath = `${archivePagePath}/finished`;
export const archivedPath = (type: EntityType) => `${archivePagePath}/${type.slug}`;

export function ArchivePage({ type }: { type?: EntityType }) {
  const counts = useArchiveCounts().data;
  const tabs = useMemo<PageNavItem[]>(
    () => [
      { label: words.finished, to: finishedPath, count: counts?.finished },
      ...entityTypes.map((each) => ({ label: each.labels.title.many, to: archivedPath(each), count: counts?.archived[each.slug] })),
    ],
    [counts],
  );
  return (
    <Page title={words.title} layout="collection">
      {type ? <ArchivedTab key={type.slug} type={type} tabs={tabs} /> : <FinishedTab tabs={tabs} />}
    </Page>
  );
}

function TabStrip({ tabs, end }: { tabs: readonly PageNavItem[]; end?: ReactNode }) {
  const phone = useBelow("md");
  return (
    <div className="flex flex-col gap-list-toolbar-rows px-edge py-list-toolbar-y">
      <ActionRow data-fill-row="">
        <SegmentedNav label={words.sectionsLabel} items={tabs} />
        {!phone && end && <div className="ms-auto flex shrink-0">{end}</div>}
      </ActionRow>
      {phone && end && <ActionRow data-fill-row="">{end}</ActionRow>}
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
  return { identify: loaded.data === undefined ? undefined : identify, failure: loadFailure(loaded), retry: loaded.refetch, options, source };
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
  const items = useMemo(() => (records ?? []).map((record): TimelineItem => ({ kind: "row", record })), [records]);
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
          <TimelineRows items={items} rowShape={rowShape} renderRow={(record, place) => renderRow(record, place, identify)} />
        </RowsCard>
      </OptionSources>
    </div>
  );
}

const rowShape = () => "archive";

const newestArchivedFirst = (a: EntityRecord, b: EntityRecord) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "");

function ArchivedTab({ type, tabs }: { type: EntityType; tabs: readonly PageNavItem[] }) {
  const list = useArchivedList(type);
  const data = useRowsData(type, list);
  const records = useMemo(() => list.data?.toSorted(newestArchivedFirst), [list.data]);
  const phone = useBelow("md");
  const today = useToday();
  const restore = useArchiveEntity(type, false);
  const busyId = restore.isPending ? restore.variables?.id : undefined;
  return (
    <>
      <TabStrip tabs={tabs} />
      <RowsBody
        type={type}
        data={data}
        records={records}
        none={{ title: words.none(type.labels), description: words.noneBody(type.labels) }}
        renderRow={(record, place, identify) => (
          <ArchivedRow key={record.id} type={type} record={record} identify={identify} phone={phone} today={today} place={place} busy={busyId === record.id} onRestore={restore.mutate} />
        )}
      />
    </>
  );
}

function FinishedTab({ tabs }: { tabs: readonly PageNavItem[] }) {
  const list = useEntityList(applicationType);
  const data = useRowsData(applicationType, list);
  const stages = data.options(applicationStageField.list);
  const records = useMemo(() => list.data && finishedApplications(list.data, stages), [list.data, stages]);
  const archiveAll = useArchiveFinished(records?.length ?? 0);
  const archive = useArchiveEntity(applicationType, true);
  const busyId = archive.isPending ? archive.variables?.id : undefined;
  const phone = useBelow("md");
  const end = data.identify && records && records.length > 0 && (
    <Button variant="outline" disabled={archiveAll.isPending} onClick={() => archiveAll.mutate()}>
      <ArchiveIcon />
      {words.archiveAll(records.length)}
    </Button>
  );
  return (
    <>
      <TabStrip tabs={tabs} end={end} />
      <RowsBody
        type={applicationType}
        data={data}
        records={records}
        none={{ title: words.noFinished, description: words.noFinishedBody }}
        renderRow={(record, place, identify) => (
          <FinishedRow key={record.id} record={record} identify={identify} phone={phone} place={place} busy={busyId === record.id} onArchive={archive.mutate} />
        )}
      />
    </>
  );
}

const placed = ({ index, position, total }: RowPlace) => ({ "data-index": index, "aria-setsize": total, "aria-posinset": position }) as ComponentProps<"li">;

interface RowButtonProps {
  label: string;
  look: { label: string; icon: LucideIcon };
  phone: boolean;
  busy: boolean;
  onClick: () => void;
}

function RowButton({ label, look: { label: text, icon: Icon }, phone, busy, onClick }: RowButtonProps) {
  if (phone) return <IconButton label={label} tooltip={text} icon={Icon} tone="default" data-edge="end" disabled={busy} onClick={onClick} />;
  return (
    <Button variant="ghost" size="sm" aria-label={label} disabled={busy} onClick={onClick}>
      <Icon />
      {text}
    </Button>
  );
}

const archiveLook = { label: copy.common.archive, icon: ArchiveIcon };
const restoreLook = { label: copy.common.restore, icon: ArchiveRestoreIcon };

interface ArchivedRowProps {
  type: EntityType;
  record: EntityRecord;
  identify: Identify;
  phone: boolean;
  today: string;
  place: RowPlace;
  busy: boolean;
  onRestore: (target: ArchiveTarget) => void;
}

const ArchivedRow = memo(function ArchivedRow({ type, record, identify, phone, today, place, busy, onRestore }: ArchivedRowProps) {
  const { title, subtitle, oneLine } = identify(type, record);
  return (
    <LinkedRecordRow
      type={type}
      id={record.id}
      title={title}
      subtitle={subtitle ? <SubtitleCell subtitle={subtitle} values={record.values} today={today} /> : undefined}
      note={record.archivedAt ? copy.records.archived.on(readDate(record.archivedAt, today, { near: copy.common.near })) : undefined}
      actions={<RowButton label={words.restoreRow(oneLine)} look={restoreLook} phone={phone} busy={busy} onClick={() => onRestore({ id: record.id, name: oneLine })} />}
      inCard
      ref={place.measure}
      item={placed(place)}
    />
  );
}, samePlace);

interface FinishedRowProps {
  record: EntityRecord;
  identify: Identify;
  phone: boolean;
  place: RowPlace;
  busy: boolean;
  onArchive: (target: ArchiveTarget) => void;
}

const FinishedRow = memo(function FinishedRow({ record, identify, phone, place, busy, onArchive }: FinishedRowProps) {
  const { title, subtitle, oneLine } = identify(applicationType, record);
  return (
    <LinkedRecordRow
      type={applicationType}
      id={record.id}
      title={title}
      subtitle={subtitle ? <SubtitleCell subtitle={subtitle} values={record.values} /> : undefined}
      trailing={<ApplicationStage values={record.values} />}
      actions={<RowButton label={words.archiveRow(oneLine)} look={archiveLook} phone={phone} busy={busy} onClick={() => onArchive({ id: record.id, name: oneLine })} />}
      inCard
      ref={place.measure}
      item={placed(place)}
    />
  );
}, samePlace);
