import {
  type BlockTimes,
  blockTimes,
  blockType,
  blockValues,
  clockMinutes,
  type ChangeKind,
  copy,
  type DatedAnswer,
  type DatedItem,
  datedColor,
  datedGroupOf,
  datedGroups,
  daysAfter,
  endBeforeStartErrors,
  type EntityRecord,
  type EntityValues,
  entityTypeOf,
  entityTypes,
  formatDay,
  formatDayRange,
  isBlockItem,
  isCalendarDay,
  isDeletedDay,
  occurrenceOn,
  type OccurrenceScope,
  isOccurrence,
  opensOn,
  type Reminder,
  readReminder,
  reminderDay,
  resolveEntityType,
  seriesShapeOf,
  type Settings,
  type WeekStart,
  shownTypes,
  weekDays,
  weekOf,
  zonedWall,
} from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon, PanelRightIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { recordPath } from "../entities/paths";
import { useBelow, useMatches } from "../hooks/use-below";
import { useExit } from "../hooks/use-exit";
import { useToday } from "../hooks/use-today";
import { newId } from "../lib/new-id";
import { useSettings } from "../settings/api";
import { DiscardChangesDialog } from "../components/DiscardChangesDialog";
import { showErrorToast, showMessageToast } from "../undo/undo";
import { blockFields, itemValues, type Placed, placedOn, placedKind, useBlockWrites, useBesideDated, useDated, useDatedTicksForgotten } from "./api";
import { type BlockEdits, editValues, pendingEdits, type SavedBlock, scopesFor } from "./block-draft";
import { BlockPanel, type PanelBlock } from "./BlockPanel";
import { Calendar, type DayPress, dayName, itemAfter, itemLabel, nounsOf, shownOnly, type WeekItems } from "./Calendar";
import { DayChip, type DayOthers, type DayTasks, DayTasksSurface, dayTasksOf, type OpenDay, othersCount, withoutTasks } from "./DayTasks";
import { allDayOrder, clickSpan, inStrip, nextHourSpan, pieceKey, spanTimes } from "./layout";
import { calendarPath } from "./paths";
import { useRepeatScope } from "./RepeatScopeDialog";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";
import { TasksPanel } from "./TasksPanel";
import { type CalendarView, isCalendarView, ViewSwitch } from "./ViewSwitch";
import { storedValue, storeValue } from "../lib/stored";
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
const noTasks: ReadonlyMap<string, DayTasks> = new Map();
const noOthers: ReadonlyMap<string, DayOthers> = new Map();
const panelKey = "calendarTasksPanel";
const panelRoom = "(width >= 90rem)";
const daysOf = (from: string, length: number) => Array.from({ length }, (_, index) => daysAfter(from, index));
const withoutBlock = ({ block: _, on: _on, ...rest }: Search): Search => rest;
const viewOnly = (search: Search): Search => (isCalendarView(search.view) ? { view: search.view } : {});
const dayOf = (search: Search, today: string) => (isCalendarDay(search.day) ? search.day : today);
const lengthOf = (view: CalendarView) => (view === "day" ? 1 : weekDays);
const words = copy.records.blocks;
const startKey = seriesShapeOf(blockType).start.key;

export function CalendarPage() {
  const settings = useSettings();
  if (settings.data) return <CalendarDays settings={settings.data} />;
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
    const groups = datedGroups(resolved);
    const allDay = (field: { type: string; field: string }) =>
      resolved.find((type) => type.slug === field.type)?.fields.some((each) => each.key === field.field && each.kind === "reminder" && each.allDay === true) === true;
    const tasks = groups.find((group) => group.fields.some(allDay))?.key ?? null;
    return { groups, tasks, nounOf: nounsOf(resolved) };
  }, [definitions]);
}

const colorOf = (record: EntityRecord) => datedColor(blockFields, record);

function occurrenceTimes(record: EntityRecord, on: string, timeZone: string): BlockTimes | null {
  const values = occurrenceOn(blockType, record.values, on, timeZone);
  return values && blockTimes(values);
}

function ruleAt(record: EntityRecord | undefined, at: string): Reminder | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  return rule && { ...rule, at };
}

function blockOf(record: EntityRecord | undefined, item: DatedItem | undefined, on: string | null, timeZone: string): PanelBlock | null {
  const drawn = item?.at && item.end ? { start: item.at, end: item.end } : null;
  if (on !== null) {
    const times = drawn ?? (record ? occurrenceTimes(record, on, timeZone) : null);
    const id = record?.id ?? item?.series ?? item?.id;
    if (!times || !id) return null;
    const rule = ruleAt(record, times.start);
    if (item) return { id, key: pieceKey(item), name: item.title, times, color: item.color, rule };
    return record ? { id, key: `${id}:${on}`, name: String(record.values.name ?? ""), times, color: colorOf(record), rule } : null;
  }
  const times = record ? blockTimes(record.values) : drawn;
  if (record && times) return { id: record.id, key: record.id, name: String(record.values.name ?? ""), times, color: colorOf(record), rule: ruleAt(record, times.start) };
  if (item && times) return { id: item.id, key: item.id, name: item.title, times, color: item.color };
  return null;
}

function repeatingDay(record: EntityRecord | undefined, from: string, timeZone: string, weekStart: WeekStart): string | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  return rule && rule.repeat !== "never" ? opensOn(rule, from, timeZone, weekStart) : null;
}

type FixedAddress = { on: string | null; day: string | null } | "drop";

interface Address {
  on: string | null;
  placed: Placed;
  today: string;
  timeZone: string;
  weekStart: WeekStart;
}

function addressFixed(record: EntityRecord | undefined, { on, placed, today, timeZone, weekStart }: Address): FixedAddress | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  if (!rule) return null;
  if (rule.repeat === "never") return on === null ? null : { on: null, day: null };
  if (on === null) return { on: opensOn(rule, today, timeZone, weekStart), day: null };
  if (!isOccurrence(rule, on, timeZone, weekStart) || placed === "gone") return "drop";
  return placed === "away" ? { on, day: on } : null;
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

const blockButton = (key: string) => shownOnly(document, `[data-slot=calendar-item][data-item-id="${key}"]`)[0];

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
  tasksOf: (answer: DatedAnswer | undefined) => ReadonlyMap<string, DayTasks>;
  othersOf: (items: readonly DatedItem[], more: Readonly<Record<string, number>>) => ReadonlyMap<string, DayOthers>;
  leadOf: (tasks: ReadonlyMap<string, DayTasks>, others: ReadonlyMap<string, DayOthers>) => WeekItems["lead"];
}

interface BesideRange {
  start: string;
  length: number;
  drawn: boolean;
}

function useBesideRange({ start, length, drawn }: BesideRange, settings: Settings, timeZone: string, { itemsOf, tasksOf, othersOf, leadOf }: Shown): WeekItems | null {
  const { from, to } = weekOf(start, settings.weekStart);
  const { weekStart } = settings;
  const range = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const read = useBesideDated(range, drawn).data;
  const answered = read?.items;
  const more = read?.more ?? noMore;
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const lead = useMemo(() => leadOf(tasksOf(read), othersOf(items, more)), [leadOf, tasksOf, othersOf, read, items, more]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, more, busy, lead } : null), [drawn, days, items, more, busy, lead]);
}

function CalendarDays({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const router = useRouter();
  const navigate = useNavigate();
  const search = useLocation({ select: (location): Search => location.search });
  const draft = useLocation({ select: (location) => location.state.blockDraft ?? null });
  const day = dayOf(search, today);
  const view = isCalendarView(search.view) ? search.view : phone ? "day" : settings.calendarView;
  const selected = typeof search.block === "string" ? search.block : null;
  const on = selected !== null && isCalendarDay(search.on) ? search.on : null;
  const selectedKey = selected !== null && on !== null ? `${selected}:${on}` : selected;
  const { from, to } = weekOf(day, settings.weekStart);
  const length = lengthOf(view);
  const start = length === 1 ? day : from;
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const counted = phone;
  const timeZone = browserTimeZone();
  const { weekStart } = settings;
  const ahead = useMemo(() => [-weekDays, weekDays].map((by) => ({ from: daysAfter(from, by), to: daysAfter(to, by), timeZone, weekStart })), [from, to, timeZone, weekStart]);
  const week = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const dated = useDated(week, ahead);
  useDatedTicksForgotten();
  const failure = loadFailure(dated);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const answered = dated.data?.items;
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const tasksShown = kinds.tasks !== null && !hidden.has(kinds.tasks);
  const press = useCallback((pressed: string, anchor: HTMLElement) => setOpenDay({ day: pressed, anchor, open: true }), []);
  const shown = useMemo<Shown>(() => {
    const groupOf = (each: Pick<DatedItem, "type" | "field">) => datedGroupOf(each, kinds.groups)?.key ?? "";
    const order = allDayOrder(timeZone);
    return {
      itemsOf: (all) => (all ? withoutTasks(all.filter((each) => !hidden.has(groupOf(each)))) : noItems),
      tasksOf: (answer) => (tasksShown ? dayTasksOf(answer, timeZone) : noTasks),
      othersOf: (items, more) => {
        if (!counted) return noOthers;
        const days = new Map<string, DatedItem[]>();
        for (const item of items) if (inStrip(item)) days.set(item.day, [...(days.get(item.day) ?? []), item]);
        for (const day of Object.keys(more)) if (!days.has(day)) days.set(day, []);
        return new Map(
          [...days].map(([day, list]) => {
            const sorted = list.toSorted(order);
            const groups = kinds.groups.flatMap((group) => {
              const inGroup = sorted.filter((item) => groupOf(item) === group.key);
              return inGroup.length > 0 ? [{ key: group.key, label: group.label, items: inGroup }] : [];
            });
            return [day, { groups, more: more[day] ?? 0 }];
          }),
        );
      },
      leadOf: (tasks, others) =>
        tasksShown || counted
          ? (on: string): ReactNode => {
              const one = tasks.get(on);
              const rest = others.get(on);
              const head = counted && length === 1;
              return (one || rest || (head && tasksShown)) && <DayChip day={on} tasks={one} others={rest && othersCount(rest)} onOpen={press} button={head} adds={tasksShown} />;
            }
          : undefined,
    };
  }, [hidden, kinds.groups, tasksShown, counted, length, press, timeZone]);
  const items = useMemo(() => shown.itemsOf(answered), [shown, answered]);
  const more = dated.data?.more ?? noMore;
  const tasks = useMemo(() => shown.tasksOf(dated.data), [shown, dated.data]);
  const others = useMemo(() => shown.othersOf(items, more), [shown, items, more]);
  const lead = useMemo(() => shown.leadOf(tasks, others), [shown, tasks, others]);
  const onDay = useMemo<DayPress | undefined>(() => {
    if (tasksShown) return { label: counted ? (name) => name : copy.calendar.tasksOn, press };
    return counted ? { label: (name) => name, press, opens: (on) => others.has(on) } : undefined;
  }, [tasksShown, counted, press, others]);
  const pastInWeek = (on: string) => from <= today && today <= to && on < today;
  const wide = useMatches(panelRoom);
  const [panelOn, setPanelOn] = useState(() => storedValue(panelKey) === "open");
  const panelShown = wide && panelOn;
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const writes = useBlockWrites();
  const queryClient = useQueryClient();
  const { ask, dialog: scopeDialog } = useRepeatScope(today);
  const record = useQuery({ ...recordQuery(blockType, selected ?? ""), enabled: selected !== null });
  const deletedDay = record.data !== undefined && isDeletedDay(record.data.values);
  const opened = deletedDay ? undefined : record.data;
  const item = answered?.find((each) => selectedKey !== null && isBlockItem(each) && pieceKey(each) === selectedKey);
  const onPlaced = on === null || selectedKey === null ? null : placedOn(queryClient, dated.data, !dated.isFetching, on, selectedKey);
  const shut = on !== null && (dated.data === undefined || onPlaced === "away" || onPlaced === "gone");
  const [draftName, setDraftName] = useState({ key: "", name: "", error: null as string | null });
  if (draft && draftName.key !== draft.key) setDraftName({ key: draft.key, name: "", error: null });
  const block = useMemo<PanelBlock | null>(
    () =>
      selected ? (shut ? null : blockOf(opened, item, on, timeZone)) : draft && { id: null, key: draft.key, name: draftName.name, times: { start: draft.start, end: draft.end }, color: draft.color },
    [selected, shut, opened, item, on, timeZone, draft, draftName.name],
  );
  const piece = useMemo<DatedItem | null>(
    () =>
      on === null || block?.id == null
        ? null
        : (item ?? { type: blockType.slug, id: block.id, title: block.name, field: startKey, day: on, at: block.times.start, end: block.times.end, color: block.color, occurrence: on }),
    [on, block, item],
  );
  const fixedAddress = selected === null ? null : addressFixed(opened, { on, placed: onPlaced, today, timeZone, weekStart });
  const saved = useMemo<SavedBlock | null>(() => {
    const ruleTimes = opened && piece?.occurrence ? occurrenceTimes(opened, piece.occurrence, timeZone) : null;
    return block?.rule && ruleTimes ? { name: block.name, color: block.color, times: block.times, rule: block.rule, ruleTimes } : null;
  }, [opened, piece, block, timeZone]);
  const [drafted, setDrafted] = useState<{ key: string | null; edits: BlockEdits; fresh: number }>({ key: null, edits: {}, fresh: 0 });
  const draftKey = saved ? (block?.key ?? null) : null;
  if (drafted.key !== draftKey) setDrafted({ key: draftKey, edits: {}, fresh: drafted.fresh + 1 });
  const pending = useMemo(() => (saved && drafted.key === draftKey ? pendingEdits(saved, drafted.edits) : {}), [saved, drafted, draftKey]);
  const dirty = Object.keys(pending).length > 0;
  const dirtyNow = useRef(dirty);
  dirtyNow.current = dirty;
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const unlessDraft = useCallback((go: () => void) => (dirtyNow.current ? setLeaving(() => go) : go()), []);
  const shownBlock = useMemo<PanelBlock | null>(() => {
    if (!block || !saved) return block;
    const { name, color, times, rule } = drafted.edits;
    const shownTimes = times ?? block.times;
    return { ...block, name: name ?? block.name, color: color === undefined ? block.color : color, times: shownTimes, rule: { ...(rule ?? saved.rule), at: shownTimes.start } };
  }, [block, saved, drafted.edits]);
  const draftEdit = (edit: BlockEdits) => setDrafted((was) => ({ ...was, edits: { ...was.edits, ...edit } }));
  const dropEdits = () => setDrafted((was) => ({ ...was, edits: {}, fresh: was.fresh + 1 }));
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

  const goToday = () => navigate({ to: calendarPath, search: viewOnly, replace: true, resetScroll: false });
  const pagerOptions = useMemo(() => ({ can: () => !dirtyNow.current }), []);
  const goStep = (by: Step) =>
    navigate({ to: calendarPath, search: (current: Search) => ({ ...viewOnly(current), day: daysAfter(dayOf(current, today), by * length) }), replace: true, resetScroll: false });
  const blockDay = selected === null ? null : (on ?? (block ? zonedWall(block.times.start, timeZone).day : null));
  const [switched, setSwitched] = useState<CalendarView | null>(null);
  const pickView = (picked: CalendarView) => {
    setSwitched(picked);
    void navigate({
      to: calendarPath,
      search: (current: Search) => ({ ...current, view: picked, ...(picked === "day" && blockDay && { day: blockDay }) }),
      ...(selected !== null && { state: true as const }),
      replace: true,
      resetScroll: false,
    });
  };
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, pagerOptions);
  const besideOf = (step: Step): BesideRange => {
    const at = pager.beside?.step === step ? pager.beside.at : daysAfter(start, step * length);
    const { settled } = pager;
    const drawn = settled === start || pager.beside?.at === at || (settled !== null && [-length, 0, length].some((by) => daysAfter(settled, by) === at));
    return { start: at, length, drawn };
  };
  const previous = useBesideRange(besideOf(-1), settings, timeZone, shown);
  const next = useBesideRange(besideOf(1), settings, timeZone, shown);
  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (isBlockItem(opened)) {
        unlessDraft(() => show((current) => ({ ...withoutBlock(current), block: opened.series ?? opened.id, ...(opened.occurrence && { on: opened.occurrence }) })));
        return;
      }
      const type = entityTypeOf(opened.type);
      if (type) void navigate({ to: recordPath(type, opened.id) });
    },
    [navigate, show, unlessDraft],
  );
  const onDraft = useCallback((times: BlockTimes) => unlessDraft(() => show(withoutBlock, { key: newId(), ...times, color: null })), [show, unlessDraft]);
  const isOpen = useCallback(
    (shown: DatedItem) => {
      const { search: current } = here();
      return current.block === (shown.series ?? shown.id) && (shown.occurrence === undefined || current.on === shown.occurrence);
    },
    [here],
  );
  const followOccurrence = useCallback(
    (changed: DatedItem, written: EntityRecord | null, from: string, day?: string) => {
      if (!written || !isOpen(changed)) return;
      const opened = repeatingDay(written, from, timeZone, weekStart);
      void navigate({
        to: calendarPath,
        search: (current: Search) => ({ ...withoutBlock(current), ...(day && { day }), block: written.id, ...(opened && { on: opened }) }),
        state: true,
        replace: true,
        resetScroll: false,
      });
    },
    [isOpen, navigate, timeZone, weekStart],
  );
  const changeOccurrence = useCallback(
    async (changed: DatedItem, scope: OccurrenceScope, values: EntityValues, kind: ChangeKind, day?: string) => {
      const written = await writes.occurrence(changed, scope, values, kind);
      const moved = readReminder(values[startKey]);
      if (scope !== "day") followOccurrence(changed, written, moved ? reminderDay(moved, timeZone) : (changed.occurrence ?? today), day);
    },
    [writes, followOccurrence, timeZone, today],
  );
  const ruleOf = useCallback(async (of: DatedItem) => readReminder((await queryClient.ensureQueryData(recordQuery(blockType, of.series ?? of.id))).values[startKey]), [queryClient]);
  const onPlace = useCallback(
    (placed: DatedItem, times: BlockTimes) => {
      if (placed.occurrence === undefined) {
        writes.place(placed, times);
        return undefined;
      }
      const moved = Date.parse(times.start) !== Date.parse(placed.at ?? "");
      return ask(placed, moved ? "move" : "resize").then((scope) => {
        if (!scope) return false;
        const send = async () => changeOccurrence(placed, scope, moved ? blockValues(times, scope === "day" ? null : await ruleOf(placed)) : { end: times.end }, placedKind(placed, times));
        send().catch((error: unknown) => showErrorToast(error, moved ? words.moveError(placed.title) : words.timeError(placed.title)));
        return true;
      });
    },
    [writes, ask, changeOccurrence, ruleOf],
  );
  const removeOccurrence = useCallback(
    (removed: DatedItem) =>
      void ask(removed, "delete").then((scope) => {
        if (!scope) return;
        if (isOpen(removed)) close();
        writes.occurrence(removed, scope, null).catch(() => {});
      }),
    [ask, isOpen, close, writes],
  );
  const onDelete = useCallback(
    (deleted: DatedItem) => {
      if (!isBlockItem(deleted)) return false;
      if (deleted.occurrence !== undefined) {
        removeOccurrence(deleted);
        return true;
      }
      if (deleted.id === here().search.block) close();
      writes.remove(deleted.id, itemValues(deleted));
      return true;
    },
    [close, here, writes, removeOccurrence],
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

  async function saveEdits() {
    if (!piece?.occurrence || !saved) return;
    const edits = pending;
    const scope = await ask(piece, "save", scopesFor(piece.occurrence, today, edits.rule !== undefined));
    if (!scope) return;
    dropEdits();
    changeOccurrence(piece, scope, editValues(saved, edits, scope), "changed", edits.times && follow(edits.times)).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
  }

  async function saveTimes(times: BlockTimes): Promise<string | null> {
    if (!block) return null;
    if (block.id === null) {
      const refused = Object.values(endBeforeStartErrors(blockType, blockValues(times)))[0];
      if (refused) return refused;
      keepDraft(times, follow(times));
      return null;
    }
    if (piece) {
      const refused = Object.values(endBeforeStartErrors(blockType, blockValues(times)))[0];
      if (refused) return refused;
      if (saved) draftEdit({ times });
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
    if (piece) {
      if (saved) draftEdit({ name });
      return null;
    }
    await writes.save(block.id, { name }, baseOf(block));
    return null;
  }

  async function saveColor(color: unknown): Promise<string | null> {
    if (!block) return null;
    const picked = typeof color === "string" ? color : null;
    if (block.id === null) keepDraft({ color: picked });
    else if (piece) {
      if (saved) draftEdit({ color: picked });
    } else await writes.save(block.id, { color: picked }, baseOf(block));
    return null;
  }

  async function saveRule(next: Reminder): Promise<string | null> {
    if (!block?.id) return null;
    if (saved) {
      draftEdit({ rule: next });
      return null;
    }
    if (!piece?.occurrence) {
      const by = Date.parse(next.at) - Date.parse(block.times.start);
      const times = { start: next.at, end: new Date(Date.parse(block.times.end) + by).toISOString() };
      await writes.save(block.id, blockValues(times, next), baseOf(block));
      return null;
    }
    return null;
  }

  const focusAfterClose = useRef<HTMLElement | null>(null);
  async function deleteOpen() {
    if (!block?.id) return;
    const { id, key } = block;
    const scope = piece ? await ask(piece, "delete") : null;
    if (piece && !scope) return;
    const button = blockButton(key);
    const next = (button && itemAfter(button)) ?? null;
    focusAfterClose.current = next;
    close();
    if (piece && scope) writes.occurrence(piece, scope, null).catch(() => {});
    else writes.remove(id, baseOf(block));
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
    if (!focusLost()) return;
    const opened = answered.find((each) => {
      const type = entityTypeOf(each.type);
      return type !== undefined && recordPath(type, each.id) === returned;
    });
    const first = (selector: string) => shownOnly(document, selector)[0];
    const target =
      first(`[data-slot=calendar-panel] a[href="${returned}"]`) ??
      (opened &&
        (first(`[data-slot=calendar] button[data-item-type="${opened.type}"][data-item-id="${opened.id}"]`) ?? first(`[data-slot=calendar] [data-slot=calendar-day-chip][data-day="${opened.day}"]`)));
    target?.focus({ preventScroll: true });
  }, [returned, answered]);

  const tasksBeside = panelShown && block === null;
  const panelExit = useExit(tasksBeside || null);
  const togglePanel = () =>
    unlessDraft(() => {
      const on = !tasksBeside;
      storeValue(panelKey, on ? "open" : "closed");
      setPanelOn(on);
      if (on && block !== null) close();
    });

  const gone = selected !== null && (isGone(record.error) || deletedDay);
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

  const fixing = fixedAddress !== null;
  const dropping = fixedAddress === "drop";
  const fixedOn = fixedAddress === "drop" ? null : (fixedAddress?.on ?? null);
  const fixedDay = fixedAddress === "drop" ? null : (fixedAddress?.day ?? null);
  useEffect(() => {
    if (!fixing) return;
    void navigate({
      to: calendarPath,
      search: dropping ? withoutBlock : ({ on: _, ...current }: Search) => ({ ...current, ...(fixedOn && { on: fixedOn }), ...(fixedDay && { day: fixedDay }) }),
      state: true,
      replace: true,
      resetScroll: false,
    });
  }, [fixing, dropping, fixedOn, fixedDay, navigate]);

  const revealed = selectedKey ?? draft?.key ?? null;
  const placed = block !== null && (selected === null || item !== undefined);
  useEffect(() => {
    if (revealed === null || !placed) return;
    const frame = requestAnimationFrame(() => reveal(selectedKey ? `[data-slot=calendar-item][data-item-id="${selectedKey}"]` : "[data-slot=calendar-draft]"));
    return () => cancelAnimationFrame(frame);
  }, [revealed, placed, selectedKey]);

  const labelOf = useCallback((labelled: DatedItem) => itemLabel(labelled, kinds.nounOf(labelled), timeZone), [kinds, timeZone]);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const thisYear = today.slice(0, 4);
  const last = days.at(-1) ?? start;
  const year = !phone || start.slice(0, 4) !== thisYear || last.slice(0, 4) !== thisYear;
  const range = length === 1 ? formatDay(start, { weekday: "short", month: "short", day: "numeric", ...(year && { year: "numeric" }) }) : formatDayRange(start, last, year);
  const draftTimes = useMemo(() => draft && { start: draft.start, end: draft.end }, [draft]);

  return (
    <Page title={phone ? range : copy.app.nav.calendar} documentTitle={[copy.app.nav.calendar]} layout="fill">
      <div className="border-b px-edge py-list-toolbar-y md:flex md:h-dialog-head md:items-center md:py-0">
        <ActionRow className="w-full">
          <Button variant="outline" onClick={() => unlessDraft(() => pager.to(length === 1 ? today : weekOf(today, settings.weekStart).from, goToday))}>
            {copy.common.when.today}
          </Button>
          <div data-joined="" className="flex max-md:me-auto">
            <IconButton
              label={length === 1 ? copy.calendar.previousDay : copy.calendar.previousWeek}
              icon={ChevronLeftIcon}
              variant="outline"
              size="icon"
              onClick={() => unlessDraft(() => pager.step(-1))}
            />
            <IconButton label={length === 1 ? copy.calendar.nextDay : copy.calendar.nextWeek} icon={ChevronRightIcon} variant="outline" size="icon" onClick={() => unlessDraft(() => pager.step(1))} />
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
          {!phone && <ViewSwitch view={view} onChange={pickView} />}
          {wide && <IconButton label={copy.calendar.tasksPanel} icon={PanelRightIcon} variant="outline" size="icon" aria-pressed={tasksBeside} onClick={togglePanel} />}
          <ShowMenu groups={kinds.groups} hidden={hidden} onToggle={toggle} onShowAll={showAll} view={phone ? { view, onChange: pickView } : undefined} />
          <NewButton create={{ label: copy.records.page.new(copy.terms.block), onClick: newBlock }} phone={phone} />
        </ActionRow>
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.calendar.loadError} error={failure} onRetry={() => void dated.refetch()} />
        </div>
      )}
      <div className="relative flex min-h-0 flex-1">
        <div ref={frame} style={fit} data-view-switched={switched === view ? view : undefined} className="flex min-h-0 min-w-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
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
            selected={selectedKey}
            draft={draftTimes}
            labelOf={labelOf}
            onOpen={onOpen}
            onDraft={onDraft}
            onPlace={onPlace}
            onLift={writes.pause}
            onDelete={onDelete}
            lead={lead}
            onDay={onDay}
            chips={!counted}
          />
        </div>
        {panelExit.value && <TasksPanel exit={panelExit.props} days={days} past={pastInWeek} answer={dated.data} today={today} timeZone={timeZone} />}
      </div>
      {openDay && (
        <DayTasksSurface
          opened={openDay}
          title={counted ? dayName(openDay.day, today) : copy.calendar.tasksOn(dayName(openDay.day, today))}
          tasks={tasks.get(openDay.day)}
          adds={tasksShown && !pastInWeek(openDay.day)}
          listsTasks={tasksShown}
          others={others.get(openDay.day)}
          today={today}
          timeZone={timeZone}
          onOpenChange={(open) => setOpenDay((was) => was && { ...was, open })}
        />
      )}
      <BlockPanel
        block={shownBlock}
        timeZone={timeZone}
        draftName={draftName.name}
        draftError={draftName.error}
        onDraftName={(name) => draft && setDraftName({ key: draft.key, name, error: null })}
        onCommitDraft={commitDraft}
        onDropDraft={dropDraft}
        onName={saveName}
        onTimes={saveTimes}
        onColor={saveColor}
        onRule={saveRule}
        draft={saved && { fresh: drafted.fresh, dirty, onSave: () => void saveEdits(), onCancel: dropEdits }}
        onDelete={() => void deleteOpen()}
        onClose={close}
        afterClose={afterPanel}
      />
      {scopeDialog}
      <DiscardChangesDialog
        open={leaving !== null}
        onKeepEditing={() => setLeaving(null)}
        onDiscard={() => {
          dirtyNow.current = false;
          dropEdits();
          leaving?.();
          setLeaving(null);
        }}
      />
    </Page>
  );
}
