import {
  copy,
  type EntityRecord,
  type EntityType,
  interactionType,
  type Option,
  richTextFirstLine,
} from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type MouseEvent, memo } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { bothLoaded } from "../api/query-client";
import { ActionRow } from "../components/Actions";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { formatInstantShort } from "../entities/fields/day";
import { newLabel, newPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { useLogInteraction, useTimeline } from "./api";
import { interactionIcon, type QuickLog } from "./look";
import { type RowPlace, samePlace, type TimelineItem, TimelineRows } from "./TimelineRows";

const words = copy.records.interactions;

const quickLogs: readonly QuickLog[] = [
  { label: words.sentMessage, kind: "message", direction: "outgoing" },
  { label: words.theyReplied, kind: "message", direction: "incoming" },
  { label: words.hadCall, kind: "call", direction: "outgoing" },
  { label: words.met, kind: "meeting", direction: "outgoing" },
];

const linkFields = interactionType.fields.flatMap((field) => (field.kind === "relation" && field.several ? [field] : []));

const mediumList = interactionType.fields.flatMap((field) => (field.key === "medium" && field.kind === "singleOption" ? [field.list] : []))[0] ?? "mediums";

const pad = "px-card py-card";

export function InteractionsSection({ of, id }: { of: EntityType; id: string }) {
  const linkKey = linkFields.find((field) => field.target === of.slug)?.key ?? of.slug;
  const timeline = useTimeline(of, id);
  const mediumOptions = useOptionList(useListDefinition(mediumList));
  const loaded = bothLoaded(timeline, mediumOptions);
  const year = useMinuteClock().getFullYear();
  const phone = useBelow("md");
  const count = timeline.data?.length ?? 0;
  return (
    <TitledCard
      title={interactionType.labels.title.many}
      count={count || undefined}
      control={<IconButton label={newLabel(interactionType)} icon={PlusIcon} size="icon-sm" data-edge="end" to={newPath(interactionType)} search={{ [linkKey]: id }} />}
      flush
    >
      <LogButtons of={of} id={id} linkKey={linkKey} />
      <Loaded
        query={loaded}
        title={copy.common.loadError(interactionType.labels.title.many)}
        inline
        className={pad}
        loading={
          <div className={pad}>
            <Skeleton role="status" aria-label={copy.common.loadingLabel} className="h-loading-row w-full" />
          </div>
        }
      >
        {(records) =>
          records.length === 0 ? (
            <div className={pad}>
              <RecordSectionEmpty>{words.empty}</RecordSectionEmpty>
            </div>
          ) : (
            <TimelineRows
              items={timelineItems(records, Date.now())}
              rowShape={(record) => (phone ? "phone" : richTextFirstLine(record.values.notes) || record.values.medium ? "two" : "one")}
              renderRow={(record, place) => <TimelineRow key={record.id} record={record} options={mediumOptions.data} year={year} phone={phone} place={place} />}
            />
          )
        }
      </Loaded>
    </TitledCard>
  );
}

function timelineItems(records: readonly EntityRecord[], now: number): TimelineItem[] {
  const upcoming = records.filter((record) => Date.parse(String(record.values.occurredAt)) > now).reverse();
  const past = records.filter((record) => !upcoming.includes(record));
  const rows = (group: readonly EntityRecord[]) => group.map((record): TimelineItem => ({ kind: "row", record }));
  if (upcoming.length === 0) return rows(past);
  return [
    { kind: "band", key: "upcoming", label: words.upcoming, count: upcoming.length },
    ...rows(upcoming),
    ...(past.length > 0 ? [{ kind: "band", key: "past", label: words.past, count: past.length } as const, ...rows(past)] : []),
  ];
}

interface TimelineRowProps {
  record: EntityRecord;
  options: readonly Option[] | undefined;
  year: number;
  phone: boolean;
  place: RowPlace;
}

const TimelineRow = memo(function TimelineRow({ record, options, year, phone, place: { index, position, total, measure } }: TimelineRowProps) {
  const { values } = record;
  const medium = options?.find((option) => option.id === values.medium)?.name;
  const date = formatInstantShort(String(values.occurredAt), year);
  return (
    <LinkedRecordRow
      type={interactionType}
      id={record.id}
      title={String(values.title ?? "")}
      subtitle={phone ? date : richTextFirstLine(values.notes) || undefined}
      note={medium}
      icon={interactionIcon(values.kind, values.direction)}
      trailing={phone ? undefined : <span className="truncate text-caption text-muted-foreground">{date}</span>}
      inCard
      ref={measure}
      item={{ "data-index": index, "aria-setsize": total, "aria-posinset": position } as ComponentProps<"li">}
    />
  );
}, samePlace);

function LogButtons({ of, id, linkKey }: { of: EntityType; id: string; linkKey: string }) {
  const log = useLogInteraction(of, id);
  const phone = useBelow("md");
  const tap = (preset: QuickLog) => (event: MouseEvent) => {
    if (event.detail > 1) return;
    log.mutate({ kind: preset.kind, direction: preset.direction, [linkKey]: [id] });
  };
  return (
    <ActionRow role="group" aria-label={words.logButtons} className="flex-wrap border-b px-card py-card-hint">
      {quickLogs.map((preset) =>
        phone ? (
          <IconButton key={preset.label} label={preset.label} icon={interactionIcon(preset.kind, preset.direction)} variant="outline" size="icon" tone="default" onClick={tap(preset)} />
        ) : (
          <LabeledLog key={preset.label} preset={preset} onClick={tap(preset)} />
        ),
      )}
    </ActionRow>
  );
}

function LabeledLog({ preset, onClick }: { preset: QuickLog; onClick: (event: MouseEvent) => void }) {
  const Icon = interactionIcon(preset.kind, preset.direction);
  return (
    <Button variant="outline" onClick={onClick}>
      <Icon data-icon="inline-start" />
      {preset.label}
    </Button>
  );
}
