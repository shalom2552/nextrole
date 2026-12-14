import {
  copy,
  type EntityRecord,
  type EntityType,
  entityTitle,
  type FieldDefinition,
  followUpField,
  hasDirection,
  type InteractionDirection,
  type InteractionKind,
  interactionType,
  type Option,
  readDate,
} from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRightIcon, ArrowRightLeftIcon, PlusIcon } from "lucide-react";
import { type ComponentProps, memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bothLoaded } from "../api/query-client";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { RecordProperty, RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { recordKey } from "../entities/api";
import { EntityInlineField, type SaveField, useSaveEntityField } from "../entities/EntityInlineField";
import { followUpText } from "../entities/fields/cells";
import { newLabel, newPath } from "../entities/paths";
import { useRefetchAt } from "../entities/use-refetch-when-due";
import { useBelow } from "../hooks/use-below";
import { interactionLinkKey } from "./link-key";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { useLogInteraction, useTimeline } from "./api";
import { InteractionRow, mediumList } from "./InteractionRow";
import { interactionIcon } from "./look";
import { type RowPlace, samePlace, type TimelineItem, TimelineRows } from "../components/TimelineRows";

const words = copy.records.interactions;

const logCooldown = 1000;

const loggedNowSlack = 60_000;

function linkKeyTo(of: EntityType): string {
  const key = interactionLinkKey(of.slug);
  if (!key) throw new Error(`no interaction link to ${of.slug}`);
  return key;
}

const pad = "px-card py-card";

export function InteractionsSection({ of, record }: { of: EntityType; record: EntityRecord }) {
  const { id } = record;
  const linkKey = linkKeyTo(of);
  const followUp = of.fields.find((field) => field.key === followUpField.key);
  const timeline = useTimeline(of, id);
  const mediumOptions = useOptionList(useListDefinition(mediumList));
  const loaded = bothLoaded(timeline, mediumOptions);
  const count = timeline.data?.length ?? 0;
  return (
    <TitledCard
      title={interactionType.labels.title.many}
      count={count || undefined}
      control={<IconButton label={newLabel(interactionType)} icon={PlusIcon} size="icon-sm" data-edge="end" to={newPath(interactionType)} search={{ [linkKey]: id }} />}
      flush
    >
      <LogButtons of={of} record={record} linkKey={linkKey} />
      {followUp && <FollowUpLine of={of} record={record} field={followUp} />}
      <Loaded
        query={loaded}
        title={copy.common.loadError(interactionType.labels.title.many)}
        inline
        className={pad}
        loading={
          <div className={pad}>
            <LoadingBlock size="row" />
          </div>
        }
      >
        {([records, options]) =>
          records.length === 0 ? (
            <div className={pad}>
              <RecordSectionEmpty>{copy.common.components.record.empty(interactionType.labels)}</RecordSectionEmpty>
            </div>
          ) : (
            <Timeline of={of} id={id} records={records} options={options} />
          )
        }
      </Loaded>
    </TitledCard>
  );
}

const occurredAt = (record: EntityRecord) => Date.parse(String(record.values.occurredAt));

function isPlanned(record: EntityRecord, now: number): boolean {
  const at = occurredAt(record);
  return at > now && at > Date.parse(record.createdAt) + loggedNowSlack;
}

function timelineItems(records: readonly EntityRecord[], now: number): TimelineItem[] {
  const upcoming = records.filter((record) => isPlanned(record, now)).reverse();
  const past = records.filter((record) => !upcoming.includes(record));
  const rows = (group: readonly EntityRecord[]) => group.map((record): TimelineItem => ({ kind: "row", row: record }));
  if (upcoming.length === 0) return rows(past);
  return [
    { kind: "band", key: "upcoming", label: words.upcoming, count: upcoming.length },
    ...rows(upcoming),
    ...(past.length > 0 ? [{ kind: "band", key: "past", label: words.past, count: past.length } as const, ...rows(past)] : []),
  ];
}

interface TimelineProps {
  of: EntityType;
  id: string;
  records: readonly EntityRecord[];
  options: readonly Option[] | undefined;
}

function Timeline({ of, id, records, options }: TimelineProps) {
  const now = useMinuteClock();
  const phone = useBelow("md");
  const today = useToday();
  const items = useMemo(() => timelineItems(records, Math.max(now.getTime(), Date.now())), [records, now]);
  useRefreshWhenPlannedPass(of, id, records, now);
  return (
    <TimelineRows
      items={items}
      rowShape={() => (phone ? "phone" : "two")}
      rowKey={recordId}
      renderRow={(record, place) => <TimelineRow key={record.id} record={record} pageId={id} options={options} phone={phone} today={today} place={place} />}
    />
  );
}

const recordId = (record: EntityRecord) => record.id;

function useRefreshWhenPlannedPass(of: EntityType, id: string, records: readonly EntityRecord[], now: Date) {
  const queryClient = useQueryClient();
  const next = useMemo(() => {
    const at = Math.max(now.getTime(), Date.now());
    const planned = records.filter((record) => isPlanned(record, at)).map(occurredAt);
    return planned.length > 0 ? Math.min(...planned) : null;
  }, [records, now]);
  useRefetchAt(next, () => queryClient.invalidateQueries({ queryKey: recordKey(of, id) }));
}

interface TimelineRowProps {
  record: EntityRecord;
  pageId: string;
  options: readonly Option[] | undefined;
  phone: boolean;
  today: string;
  place: RowPlace;
}

const TimelineRow = memo(function TimelineRow({ record, pageId, options, phone, today, place: { index, position, total, measure } }: TimelineRowProps) {
  return (
    <InteractionRow
      record={record}
      leaveOut={pageId}
      options={options}
      phone={phone}
      date={readDate(String(record.values.occurredAt), today, { time: true })}
      ref={measure}
      item={{ "data-index": index, "aria-setsize": total, "aria-posinset": position } as ComponentProps<"li">}
    />
  );
}, samePlace);

function FollowUpLine({ of, record, field }: { of: EntityType; record: EntityRecord; field: FieldDefinition }) {
  const id = useId();
  const save = useSaveEntityField(of, record.id);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const saving = useRef(0);
  const value = record.values[field.key];
  const shown = followUpText(value, useToday());

  useEffect(() => {
    if (open) document.getElementById(id)?.focus();
  }, [open, id]);

  const closeIfLeft = () => {
    const element = box.current;
    if (element && saving.current === 0 && !element.contains(document.activeElement) && !element.querySelector("[aria-invalid]")) setOpen(false);
  };
  const saveThenClose: SaveField = async (saved, next) => {
    saving.current += 1;
    let refusal: string | null;
    try {
      refusal = await save(saved, next);
    } finally {
      saving.current -= 1;
    }
    if (refusal === null) closeIfLeft();
    return refusal;
  };

  if (!open && shown === null) {
    return (
      <div data-fill-row="" className="border-b px-card py-card-hint max-md:flex">
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <PlusIcon data-icon="inline-start" />
          {copy.records.followUps.add}
        </Button>
      </div>
    );
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears focus leaving the control inside.
    <div
      ref={box}
      data-slot="record-properties"
      className="border-b px-card py-card-hint"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeIfLeft();
      }}
    >
      <RecordProperty label={field.label} htmlFor={id}>
        {open ? (
          <EntityInlineField type={of} id={id} field={field} value={value} onSave={saveThenClose} />
        ) : (
          <button
            id={id}
            type="button"
            data-slot="follow-up-summary"
            aria-describedby={`${id}-shown`}
            className="-mx-input-x flex min-h-property min-w-0 items-center rounded-item px-input-x text-start text-body transition-colors hover:bg-muted"
            onClick={() => setOpen(true)}
          >
            <span id={`${id}-shown`} className="truncate">
              {shown}
            </span>
          </button>
        )}
      </RecordProperty>
    </div>
  );
}

function LogButtons({ of, record, linkKey }: { of: EntityType; record: EntityRecord; linkKey: string }) {
  const { id } = record;
  const log = useLogInteraction();
  const hint = useId();
  const [direction, setDirection] = useState<InteractionDirection>("outgoing");
  const busy = useRef(new Set<InteractionKind>());
  const [shownBusy, setShownBusy] = useState<ReadonlySet<InteractionKind>>(new Set());
  const timers = useRef<Set<ReturnType<typeof setTimeout>> | null>(null);
  useEffect(() => {
    const pending = new Set<ReturnType<typeof setTimeout>>();
    timers.current = pending;
    return () => {
      timers.current = null;
      for (const timer of pending) clearTimeout(timer);
    };
  }, []);

  const release = (kind: InteractionKind) => {
    busy.current.delete(kind);
    setShownBusy(new Set(busy.current));
  };

  const tap = (kind: InteractionKind) => () => {
    if (busy.current.has(kind)) return;
    busy.current.add(kind);
    setShownBusy(new Set(busy.current));
    log.mutateAsync({ values: { kind, direction: hasDirection(kind) ? direction : "outgoing", [linkKey]: [id] } }).then(
      () => {
        setDirection("outgoing");
        const pending = timers.current;
        if (!pending) return;
        const timer = setTimeout(() => {
          pending.delete(timer);
          release(kind);
        }, logCooldown);
        pending.add(timer);
      },
      () => release(kind),
    );
  };
  const them = entityTitle(of, record);
  const [from, to] = direction === "outgoing" ? [words.you, them] : [them, words.you];
  const side = (name: string) => <span className={name === words.you ? "shrink-0 text-muted-foreground" : "min-w-0 truncate leading-(--spacing-stacked-line)"}>{name}</span>;
  const logButton = (kind: InteractionKind, className: string) => {
    const Icon = interactionIcon(kind, direction);
    return (
      <Button key={kind} variant="outline" aria-disabled={shownBusy.has(kind) || undefined} className={className} onClick={tap(kind)}>
        <Icon data-icon="inline-start" />
        <span className="truncate leading-(--spacing-stacked-line)">{words.logShown[kind]}</span>
      </Button>
    );
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: Chrome neither scrolls nor lets shrink what a fieldset holds.
    <div role="group" aria-label={words.logButtons} className="@container/log-row border-b">
      <div className="flex min-w-0 flex-wrap items-center gap-buttons px-card py-card-hint @log-row/log-row:flex-nowrap">
        <div data-slot="log-direction" data-joined="" className="grid w-full min-w-0 grid-cols-2 @log-row/log-row:flex @log-row/log-row:w-auto">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                aria-label={words.directionLine(from, to)}
                aria-describedby={hint}
                data-slot="direction-line"
                className="col-span-2 min-w-0 shrink justify-start pointer-coarse:h-button-hit"
                onClick={() => setDirection(direction === "outgoing" ? "incoming" : "outgoing")}
              >
                {side(from)}
                <ArrowRightIcon className="text-muted-foreground" />
                {side(to)}
                <span data-slot="swap-direction" className="ms-auto flex size-chip shrink-0 items-center justify-center rounded-item text-muted-foreground transition-colors">
                  <ArrowRightLeftIcon />
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{words.swapDirection}</TooltipContent>
          </Tooltip>
          {logButton("message", "min-w-0 pointer-coarse:h-button-hit")}
          {logButton("call", "min-w-0 pointer-coarse:h-button-hit")}
        </div>
        <span id={hint} hidden>
          {words.swapDirection}
        </span>
        {logButton("meeting", "pointer-coarse:h-button-hit @max-log-row/log-row:flex-1")}
      </div>
    </div>
  );
}
