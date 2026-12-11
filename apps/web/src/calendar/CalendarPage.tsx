import {
  type BlockTimes,
  blockTimes,
  blockType,
  blockValues,
  clockMinutes,
  copy,
  type DatedAnswer,
  type DatedItem,
  datedGroupOf,
  datedGroups,
  daysAfter,
  endBeforeStartErrors,
  type EntityRecord,
  type EntityValues,
  entityTypeOf,
  entityTypes,
  formatClock,
  formatDayRange,
  isBlockItem,
  isCalendarDay,
  readDate,
  type ResolvedEntityType,
  resolveEntityType,
  type Settings,
  shownTypes,
  weekDays,
  weekOf,
  zonedWall,
} from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { focusLost } from "@/lib/focus-lost";
import { browserTimeZone, errorMessage } from "../api/client";
import { isGone, loadFailure } from "../api/query-client";
import { useFitHeight } from "../components/fit-height";
import { useReturnedFrom } from "../components/history-trail";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { NewButton } from "../components/NewButton";
import { Page } from "../components/Page";
import { ActionRow } from "../components/page-parts";
import { useAllCustomFields } from "../custom-fields/api";
import { recordQuery } from "../entities/api";
import { webEntityParts } from "../entities/parts";
import { newPath, recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { newId } from "../lib/new-id";
import { useSettings } from "../settings/api";
import { showErrorToast, showMessageToast } from "../undo/undo";
import { itemValues, useBlockWrites, useBesideDated, useDated } from "./api";
import { BlockPanel, type PanelBlock } from "./BlockPanel";
import { Calendar, itemAfter, shownOnly, type WeekItems } from "./Calendar";
import { clickSpan, nextHourSpan, spanTimes } from "./layout";
import { calendarPath } from "./paths";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";
import type { Step } from "../components/swipe";
import { usePager } from "../components/pager";

interface BlockDraft extends BlockTimes {
  key: string;
  color: string | null;
}

type DraftValues = BlockDraft & { name: string };

declare module "@tanstack/history" {
  interface HistoryState {
    blockPanel?: boolean;
    blockDraft?: BlockDraft;
  }
}

type Search = Record<string, unknown>;

const noItems: readonly DatedItem[] = [];
const noMore: Readonly<Record<string, number>> = {};
const daysOf = (from: string) => Array.from({ length: weekDays }, (_, index) => daysAfter(from, index));
const withoutBlock = ({ block: _, ...rest }: Search): Search => rest;
const dayOf = (search: Search, today: string) => (isCalendarDay(search.day) ? search.day : today);
const words = copy.records.blocks;

export function CalendarPage() {
  const settings = useSettings();
  if (settings.data) return <CalendarWeek settings={settings.data} />;
  return (
    <Page title={copy.app.nav.calendar} layout="fill">
      <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" className="m-edge" />}>
        {() => null}
      </Loaded>
    </Page>
  );
}

function useDatedKinds() {
  const definitions = useAllCustomFields(shownTypes).data;
  return useMemo(() => {
    const resolved = entityTypes.map((type) => resolveEntityType(type, definitions ?? []));
    const nouns = new Map(resolved.flatMap((type) => type.fields.map((field) => [`${type.slug}:${field.key}`, field.calendarNoun?.title.one ?? field.label] as const)));
    const groups = datedGroups(resolved);
    const adds = resolved.flatMap((type) =>
      type.fields.flatMap((field) => {
        const group = groups.find((each) => each.fields.some((one) => one.type === type.slug && one.field === field.key));
        return field.custom === null && field.kind === "reminder" && field.allDay && group ? [{ type, field: field.key, group: group.key }] : [];
      }),
    );
    return { groups, adds, nounOf: (item: DatedItem) => nouns.get(`${item.type}:${item.field}`) ?? "" };
  }, [definitions]);
}

function whenOf(item: DatedItem, timeZone: string, today: string): string {
  const when =
    item.overdue !== undefined
      ? copy.calendar.overdue(readDate(item.at ?? item.overdue, today, { time: item.at !== null }))
      : item.at === null
        ? copy.calendar.allDay
        : item.end === null
          ? formatClock(item.at, timeZone)
          : copy.calendar.timeRange(formatClock(item.at, timeZone), formatClock(item.end, timeZone));
  return item.done ? copy.calendar.done(when) : when;
}

const leadOf = (item: DatedItem) => webEntityParts[item.type].tick?.({ id: item.id, title: item.title, done: item.done === true });

function blockOf(record: EntityRecord | undefined, item: DatedItem | undefined): PanelBlock | null {
  const times = record ? blockTimes(record.values) : item?.at && item.end ? { start: item.at, end: item.end } : null;
  if (record && times) return { id: record.id, key: record.id, name: String(record.values.name ?? ""), times, color: typeof record.values.color === "string" ? record.values.color : null };
  if (item && times) return { id: item.id, key: item.id, name: item.title, times, color: item.color };
  return null;
}

const baseOf = (block: PanelBlock): EntityValues => ({ name: block.name, color: block.color, ...blockValues(block.times) });

function draftEdits(sent: DraftValues, now: DraftValues): EntityValues | null {
  const name = now.name.trim();
  const edits: EntityValues = {
    ...(name !== "" && name !== sent.name && { name }),
    ...(now.color !== sent.color && { color: now.color }),
    ...((now.start !== sent.start || now.end !== sent.end) && blockValues(now)),
  };
  return Object.keys(edits).length > 0 ? edits : null;
}

const blockButton = (id: string) => shownOnly(document, `[data-slot=calendar-item][data-item-id="${id}"]`)[0];

function reveal(selector: string) {
  const item = shownOnly(document, selector)[0];
  const scroller = item?.closest<HTMLElement>("[data-slot=calendar-scroller]");
  if (!item || !scroller) return;
  const sheet = document.querySelector<HTMLElement>("[data-slot=drawer-content]");
  const area = scroller.getBoundingClientRect();
  const bottom = sheet ? Math.min(area.bottom, window.innerHeight - sheet.offsetHeight) : area.bottom;
  const box = item.getBoundingClientRect();
  const above = (item.closest<HTMLElement>("[data-slot=calendar-grid]")?.offsetHeight ?? 0) / 48;
  const top = area.top + above;
  const by = box.top < top ? box.top - top : box.bottom > bottom ? Math.min(box.top - top, box.bottom - bottom) : 0;
  if (by !== 0) scroller.scrollBy({ top: by, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

interface Shown {
  itemsOf: (all: readonly DatedItem[] | undefined) => readonly DatedItem[];
  moreOf: (answer: DatedAnswer | undefined) => Readonly<Record<string, number>>;
}

function useBesideWeek({ start, drawn }: { start: string; drawn: boolean }, timeZone: string, { itemsOf, moreOf }: Shown): WeekItems | null {
  const range = useMemo(() => ({ from: start, to: daysAfter(start, weekDays - 1), timeZone }), [start, timeZone]);
  const read = useBesideDated(range, drawn).data;
  const answered = read?.items;
  const more = useMemo(() => moreOf(read), [moreOf, read]);
  const days = useMemo(() => daysOf(start), [start]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, more, busy } : null), [drawn, days, items, more, busy]);
}

function CalendarWeek({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const router = useRouter();
  const navigate = useNavigate();
  const search = useLocation({ select: (location): Search => location.search });
  const draft = useLocation({ select: (location) => location.state.blockDraft ?? null });
  const day = dayOf(search, today);
  const selected = typeof search.block === "string" ? search.block : null;
  const { from, to } = weekOf(day, settings.weekStart);
  const days = useMemo(() => daysOf(from), [from]);
  const timeZone = browserTimeZone();
  const ahead = useMemo(() => [-days.length, days.length].map((by) => ({ from: daysAfter(from, by), to: daysAfter(to, by), timeZone })), [from, to, days.length, timeZone]);
  const dated = useDated({ from, to, timeZone }, ahead);
  const failure = loadFailure(dated);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const answered = dated.data?.items;
  const shown = useMemo<Shown>(() => {
    const isShown = (each: Pick<DatedItem, "type" | "field">) => !hidden.has(datedGroupOf(each, kinds.groups)?.key ?? "");
    return {
      itemsOf: (all) => (all ? all.filter(isShown) : noItems),
      moreOf: (answer) => {
        const rests = answer?.overdueMore.filter(isShown) ?? [];
        if (rests.length === 0) return answer?.more ?? noMore;
        const more = { ...answer?.more };
        for (const rest of rests) more[rest.day] = (more[rest.day] ?? 0) + rest.more;
        return more;
      },
    };
  }, [hidden, kinds.groups]);
  const items = useMemo(() => shown.itemsOf(answered), [shown, answered]);
  const more = useMemo(() => shown.moreOf(dated.data), [shown, dated.data]);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const writes = useBlockWrites();
  const record = useQuery({ ...recordQuery(blockType, selected ?? ""), enabled: selected !== null });
  const item = answered?.find((each) => selected !== null && isBlockItem(each, selected));
  const [draftName, setDraftName] = useState({ key: "", name: "", error: null as string | null });
  if (draft && draftName.key !== draft.key) setDraftName({ key: draft.key, name: "", error: null });
  const block = useMemo<PanelBlock | null>(
    () => (selected ? blockOf(record.data, item) : draft && { id: null, key: draft.key, name: draftName.name, times: { start: draft.start, end: draft.end }, color: draft.color }),
    [selected, record.data, item, draft, draftName.name],
  );
  const latest = useRef({ draft, name: draftName.name });
  latest.current = { draft, name: draftName.name };
  const creating = useRef(new Map<string, DraftValues>());
  if (draft && creating.current.has(draft.key)) creating.current.set(draft.key, { ...draft, name: draftName.name });

  const here = useCallback(() => router.state.location as { search: Search; state: { blockPanel?: boolean; blockDraft?: BlockDraft } }, [router]);
  const show = useCallback(
    (next: (current: Search) => Search, blockDraft?: BlockDraft) => {
      const { search: current, state } = here();
      const open = typeof current.block === "string" || state.blockDraft !== undefined;
      void navigate({ to: calendarPath, search: next, state: { blockPanel: open ? state.blockPanel === true : true, blockDraft }, replace: open, resetScroll: false });
    },
    [here, navigate],
  );
  const close = useCallback(() => {
    if (here().state.blockPanel) router.history.back();
    else void navigate({ to: calendarPath, search: withoutBlock, state: {}, replace: true, resetScroll: false });
  }, [here, navigate, router]);
  const keepDraft = (patch: Partial<BlockDraft>, nextDay?: string) => {
    const { state } = here();
    if (!state.blockDraft) return;
    void navigate({
      to: calendarPath,
      search: (current: Search) => (nextDay ? { ...current, day: nextDay } : current),
      state: { blockPanel: state.blockPanel, blockDraft: { ...state.blockDraft, ...patch } },
      replace: true,
      resetScroll: false,
    });
  };
  const follow = (times: BlockTimes) => {
    const moved = zonedWall(times.start, timeZone).day;
    return days.includes(moved) ? undefined : moved;
  };

  const goTo = (next: string | null) => navigate({ to: calendarPath, search: next === null ? {} : { day: next }, resetScroll: false });
  const goStep = (by: Step) => navigate({ to: calendarPath, search: (current: Search) => ({ day: daysAfter(dayOf(current, today), by * weekDays) }), resetScroll: false });
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, from, goStep);
  const besideOf = (step: Step) => {
    const start = pager.beside?.step === step ? pager.beside.at : daysAfter(from, step * weekDays);
    const { settled } = pager;
    const drawn = settled === from || pager.beside?.at === start || (settled !== null && [-weekDays, 0, weekDays].some((by) => daysAfter(settled, by) === start));
    return { start, drawn };
  };
  const previous = useBesideWeek(besideOf(-1), timeZone, shown);
  const next = useBesideWeek(besideOf(1), timeZone, shown);
  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (isBlockItem(opened)) return show((current) => ({ ...current, block: opened.id }));
      const type = entityTypeOf(opened.type);
      if (type) void navigate({ to: recordPath(type, opened.id) });
    },
    [navigate, show],
  );
  const onDraft = useCallback((times: BlockTimes) => show(withoutBlock, { key: newId(), ...times, color: null }), [show]);
  const onDelete = useCallback(
    (deleted: DatedItem) => {
      if (!isBlockItem(deleted)) return false;
      if (deleted.id === here().search.block) close();
      writes.remove(deleted.id, itemValues(deleted));
      return true;
    },
    [close, here, writes],
  );
  const newBlock = () => {
    const start = days.includes(today) ? today : (days[0] ?? today);
    const now = zonedWall(new Date().toISOString(), timeZone).minutes;
    onDraft(spanTimes(start === today ? nextHourSpan(start, now) : clickSpan(start, hours.from, snap), timeZone));
  };

  function commitDraft(key: string) {
    const { draft: current, name } = latest.current;
    const typed = name.trim();
    if (!current || current.key !== key || typed === "" || creating.current.has(key)) return;
    const sent = { ...current, name: typed };
    creating.current.set(key, sent);
    writes.create({ name: typed, color: current.color, ...blockValues(current) }).then(
      (created) => {
        const edits = draftEdits(sent, creating.current.get(key) ?? sent);
        if (edits) writes.save(created.id, edits, created.values).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
        const { state } = here();
        if (state.blockDraft?.key !== key) return;
        void navigate({ to: calendarPath, search: (search: Search) => ({ ...search, block: created.id }), state: { blockPanel: state.blockPanel }, replace: true, resetScroll: false });
      },
      (error: unknown) => {
        creating.current.delete(key);
        setDraftName((was) => (was.key === key ? { ...was, error: errorMessage(error, copy.records.page.createError(copy.terms.block)) } : was));
      },
    );
  }

  function dropDraft(key: string) {
    latest.current = { draft: null, name: "" };
    if (here().state.blockDraft?.key === key) close();
  }

  async function saveTimes(times: BlockTimes): Promise<string | null> {
    if (!block) return null;
    if (block.id === null) {
      const refused = Object.values(endBeforeStartErrors(blockType, blockValues(times)))[0];
      if (refused) return refused;
      keepDraft(times, follow(times));
      return null;
    }
    await writes.save(block.id, blockValues(times), baseOf(block));
    const moved = follow(times);
    if (moved) void navigate({ to: calendarPath, search: (current: Search) => ({ ...current, day: moved }), state: true, replace: true, resetScroll: false });
    return null;
  }

  async function saveName(name: unknown): Promise<string | null> {
    if (!block?.id) return null;
    if (typeof name !== "string" || name.trim() === "") return copy.fields.value.required(words.name);
    await writes.save(block.id, { name }, baseOf(block));
    return null;
  }

  async function saveColor(color: unknown): Promise<string | null> {
    if (!block) return null;
    const picked = typeof color === "string" ? color : null;
    if (block.id === null) keepDraft({ color: picked });
    else await writes.save(block.id, { color: picked }, baseOf(block));
    return null;
  }

  const focusAfterClose = useRef<HTMLElement | null>(null);
  function deleteOpen() {
    if (!block?.id) return;
    const { id } = block;
    const button = blockButton(id);
    focusAfterClose.current = (button && itemAfter(button)) ?? null;
    close();
    writes.remove(id, baseOf(block));
  }

  function afterPanel(id: string | null) {
    const next = focusAfterClose.current;
    focusAfterClose.current = null;
    if (!focusLost()) return;
    const target = id ? blockButton(id) : null;
    (target ?? (next?.isConnected ? next : null))?.focus({ preventScroll: true });
  }

  const returned = useReturnedFrom();
  const refocused = useRef(false);
  useEffect(() => {
    if (!returned || !answered || refocused.current) return;
    refocused.current = true;
    const opened = answered.find((each) => {
      const type = entityTypeOf(each.type);
      return type !== undefined && recordPath(type, each.id) === returned;
    });
    if (opened && focusLost()) shownOnly(document, `[data-slot=calendar] button[data-item-type="${opened.type}"][data-item-id="${opened.id}"]`)[0]?.focus({ preventScroll: true });
  }, [returned, answered]);

  const gone = selected !== null && isGone(record.error);
  const seen = useRef<string | null>(null);
  const shownId = block?.id;
  useEffect(() => {
    if (shownId) seen.current = shownId;
  }, [shownId]);
  useEffect(() => {
    if (!gone) return;
    if (seen.current !== selected) showMessageToast(copy.calendar.blockGone);
    close();
  }, [gone, selected, close]);

  const revealed = selected ?? draft?.key ?? null;
  const placed = block !== null && (selected === null || item !== undefined);
  useEffect(() => {
    if (revealed === null || !placed) return;
    const frame = requestAnimationFrame(() => reveal(selected ? `[data-slot=calendar-item][data-item-id="${selected}"]` : "[data-slot=calendar-draft]"));
    return () => cancelAnimationFrame(frame);
  }, [revealed, placed, selected]);

  const labelOf = useCallback((labelled: DatedItem) => copy.calendar.itemName(labelled.title, kinds.nounOf(labelled), whenOf(labelled, timeZone, today)), [kinds, timeZone, today]);
  const adds = useMemo(() => kinds.adds.filter((add) => !hidden.has(add.group)), [kinds.adds, hidden]);
  const addOn = useCallback((on: string, name: string) => (adds.length > 0 ? <AddOnDay adds={adds} day={on} dayName={name} /> : null), [adds]);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const thisYear = today.slice(0, 4);
  const range = formatDayRange(from, to, !phone || from.slice(0, 4) !== thisYear || to.slice(0, 4) !== thisYear);
  const draftTimes = useMemo(() => draft && { start: draft.start, end: draft.end }, [draft]);

  return (
    <Page title={phone ? range : copy.app.nav.calendar} documentTitle={[copy.app.nav.calendar]} layout="fill">
      <div className="border-b px-edge py-list-toolbar-y md:flex md:h-dialog-head md:items-center md:py-0">
        <ActionRow className="w-full">
          <Button variant="outline" onClick={() => pager.to(weekOf(today, settings.weekStart).from, () => goTo(null))}>
            {copy.common.when.today}
          </Button>
          <div data-joined="" className="flex max-md:me-auto">
            <IconButton label={copy.calendar.previousWeek} icon={ChevronLeftIcon} variant="outline" size="icon" onClick={() => pager.step(-1)} />
            <IconButton label={copy.calendar.nextWeek} icon={ChevronRightIcon} variant="outline" size="icon" onClick={() => pager.step(1)} />
          </div>
          {phone ? (
            <p aria-live="polite" className="sr-only">
              {range}
            </p>
          ) : (
            <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-group-title">
              {range}
            </h2>
          )}
          <ShowMenu groups={kinds.groups} hidden={hidden} onToggle={toggle} onShowAll={showAll} />
          <NewButton create={{ label: copy.records.page.new(copy.terms.block), onClick: newBlock }} phone={phone} />
        </ActionRow>
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.calendar.loadError} error={failure} onRetry={() => void dated.refetch()} />
        </div>
      )}
      <div ref={frame} style={fit} className="flex min-h-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
        <Calendar
          days={days}
          items={items}
          more={more}
          busy={dated.data === undefined && failure === null}
          previous={previous}
          next={next}
          timeZone={timeZone}
          today={today}
          hours={hours}
          snap={snap}
          selected={selected}
          draft={draftTimes}
          labelOf={labelOf}
          onOpen={onOpen}
          onDraft={onDraft}
          onPlace={writes.place}
          onLift={writes.pause}
          onDelete={onDelete}
          leadOf={leadOf}
          addOn={addOn}
        />
      </div>
      <BlockPanel
        block={block}
        timeZone={timeZone}
        draftName={draftName.name}
        draftError={draftName.error}
        onDraftName={(name) => draft && setDraftName({ key: draft.key, name, error: null })}
        onCommitDraft={commitDraft}
        onDropDraft={dropDraft}
        onName={saveName}
        onTimes={saveTimes}
        onColor={saveColor}
        onDelete={deleteOpen}
        onClose={close}
        afterClose={afterPanel}
      />
    </Page>
  );
}

function AddOnDay({ adds, day, dayName }: { adds: readonly { type: ResolvedEntityType; field: string }[]; day: string; dayName: string }) {
  return adds.map(({ type, field }) => (
    <Link
      key={`${type.slug}:${field}`}
      to={newPath(type)}
      search={{ [field]: day }}
      aria-label={copy.calendar.newOn(copy.records.page.new(type.labels), dayName)}
      className="flex h-chip shrink-0 items-center gap-calendar-chip rounded-item px-calendar-item-x text-calendar-chip text-faint hover:bg-muted hover:text-muted-foreground max-md:justify-center"
    >
      <PlusIcon aria-hidden className="size-icon shrink-0" />
      <span className="min-w-0 truncate max-md:hidden">{type.labels.title.one}</span>
    </Link>
  ));
}
