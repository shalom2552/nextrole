import {
  type BlockTimes,
  blockTimes,
  blockType,
  blockValues,
  clockMinutes,
  type ChangeKind,
  copy,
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
  reminderOf,
  type RichTextDoc,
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
import { type HistoryState, type RouterHistory, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { focusLost } from "@/lib/focus-lost";
import { browserTimeZone, errorMessage } from "../api/client";
import { isGone, loadFailure } from "../api/query-client";
import { useFitHeight } from "../components/fit-height";
import { useReturnedFrom } from "../components/history-trail";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { useAllCustomFields } from "../custom-fields/api";
import { recordQuery } from "../entities/api";
import { recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useExit } from "../hooks/use-exit";
import { useToday } from "../hooks/use-today";
import { newId } from "../lib/new-id";
import { useSettings } from "../settings/api";
import { DiscardChangesDialog } from "../components/DiscardChangesDialog";
import { showErrorToast, showMessageToast } from "../undo/undo";
import { blockFields, itemValues, type Placed, placedOn, placedKind, useBlockWrites, useBesideDated, useDated, useDatedTicksForgotten } from "./api";
import { type BlockEdits, type BlockValues, editValues, pendingEdits, type SavedBlock, scopesFor } from "./block-draft";
import { BlockPanel, type PanelBlock, type PanelKey } from "./BlockPanel";
import { Calendar, type CalendarHead, dayName, type HeadLook, itemAfter, itemLabel, nounsOf, shownOnly, type WeekItems } from "./Calendar";
import { CalendarPanel } from "./CalendarPanel";
import { type DayGroup, DayTasksSurface, type OpenDay } from "./DayTasks";
import { clickSpan, headDays, nextHourSpan, pieceKey, spanTimes } from "./layout";
import { calendarPath } from "./paths";
import { useRepeatScope } from "./RepeatScopeDialog";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";
import { type CalendarView, isCalendarView, ViewSwitch } from "./ViewSwitch";
import { ToolbarShell } from "../lists/ToolbarShell";
import { WithSidePanel } from "../components/page-parts";
import type { Step } from "../components/swipe";
import { usePager } from "../components/pager";

interface BlockDraft extends BlockTimes, BlockValues {
  key: string;
  rule: Reminder | null;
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
const daysOf = (from: string, length: number) => Array.from({ length }, (_, index) => daysAfter(from, index));
const withoutBlock = ({ block: _, on: _on, ...rest }: Search): Search => rest;
const keptPanel =
  (blockDraft: BlockDraft | undefined) =>
  (was: HistoryState): HistoryState => ({ ...was, blockPanel: was.blockPanel === true, blockDraft });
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

const idOf = (value: unknown) => (typeof value === "string" ? value : null);

function linksOf(day: EntityRecord | undefined, series: EntityRecord | undefined): Omit<BlockValues, "color"> & Pick<PanelBlock, "related"> {
  return {
    application: idOf(day?.values.application),
    contact: idOf(day?.values.contact),
    notes: (series?.values.notes as RichTextDoc | null | undefined) ?? null,
    related: day?.related,
  };
}

function blockOf(record: EntityRecord | undefined, part: EntityRecord | undefined, item: DatedItem | undefined, on: string | null, timeZone: string): PanelBlock | null {
  const drawn = item?.at && item.end ? { start: item.at, end: item.end } : null;
  if (on !== null) {
    const times = drawn ?? (record ? occurrenceTimes(record, on, timeZone) : null);
    const id = record?.id ?? item?.series ?? item?.id;
    if (!times || !id) return null;
    const rule = ruleAt(record, times.start);
    const links = linksOf(part ?? record, record);
    if (item) return { id, key: pieceKey(item), name: item.title, times, color: item.color, rule, ...links };
    return record ? { id, key: `${id}:${on}`, name: String(record.values.name ?? ""), times, color: colorOf(record), rule, ...links } : null;
  }
  const times = record ? blockTimes(record.values) : drawn;
  if (record && times) return { id: record.id, key: record.id, name: String(record.values.name ?? ""), times, color: colorOf(record), rule: ruleAt(record, times.start), ...linksOf(record, record) };
  if (item && times) return { id: item.id, key: item.id, name: item.title, times, color: item.color, ...linksOf(undefined, undefined) };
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

interface Sent {
  keys: readonly string[];
  edits: BlockEdits;
}

const withSent = (item: DatedItem, { name, color, times }: BlockEdits): DatedItem => ({
  ...item,
  ...(name !== undefined && { title: name }),
  ...(color !== undefined && { color }),
  ...(times && { at: times.start, end: times.end }),
});

const repeats = (rule: Reminder | null | undefined) => rule != null && rule.repeat !== "never";

const holdsMore = (block: PanelBlock) => block.id === null && (block.application !== null || block.contact !== null || block.notes !== null || repeats(block.rule));

const draftRule = (draft: BlockDraft): Reminder => ({ ...(draft.rule ?? reminderOf({ at: draft.start, timed: true }, "never")), at: draft.start });

const baseOf = (block: PanelBlock): EntityValues => ({ name: block.name, color: block.color, application: block.application, contact: block.contact, ...blockValues(block.times) });

const draftValueKeys = ["color", "application", "contact", "notes"] as const;

const setValues = (draft: BlockValues): EntityValues => Object.fromEntries(draftValueKeys.flatMap((key) => (key === "color" || draft[key] !== null ? [[key, draft[key]]] : [])));

function draftEdits(sent: DraftValues, now: DraftValues): EntityValues | null {
  const name = now.name.trim();
  const edits: EntityValues = {
    ...(name !== "" && name !== sent.name && { name }),
    ...Object.fromEntries(draftValueKeys.flatMap((key) => (now[key] !== sent[key] ? [[key, now[key]]] : []))),
    ...((now.start !== sent.start || now.end !== sent.end || now.rule !== sent.rule) && blockValues(now, now.rule)),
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

type ItemsOf = (all: readonly DatedItem[] | undefined) => readonly DatedItem[];

interface BesideRange {
  start: string;
  length: number;
  drawn: boolean;
}

function useBesideRange({ start, length, drawn }: BesideRange, settings: Settings, timeZone: string, itemsOf: ItemsOf): WeekItems | null {
  const { from, to } = weekOf(start, settings.weekStart);
  const { weekStart } = settings;
  const range = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const read = useBesideDated(range, drawn).data;
  const answered = read?.items;
  const more = read?.more ?? noMore;
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, more, busy } : null), [drawn, days, items, more, busy]);
}

function useBackKeepsPlace(history: RouterHistory) {
  useEffect(() => {
    let seen = history.location;
    return history.subscribe(({ location, action }) => {
      const left = seen;
      seen = location;
      if ((action.type !== "BACK" && action.type !== "GO") || !left.state.blockPanel || location.state.blockPanel || left.pathname !== location.pathname) return;
      const place = new URLSearchParams(left.search);
      place.delete("block");
      place.delete("on");
      const href = `${location.pathname}${place.size > 0 ? `?${place}` : ""}`;
      if (href !== location.href) history.replace(href, location.state);
    });
  }, [history]);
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
  const headLook: HeadLook = !phone ? "names" : length > 1 ? "counts" : "summary";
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
  const itemsOf = useCallback<ItemsOf>((all) => (all ? all.filter((each) => !hidden.has(datedGroupOf(each, kinds.groups)?.key ?? "")) : noItems), [hidden, kinds.groups]);
  const [sent, setSent] = useState<Sent | null>(null);
  const items = useMemo(() => {
    const shown = itemsOf(answered);
    return sent ? shown.map((each) => (isBlockItem(each) && sent.keys.includes(pieceKey(each)) ? withSent(each, sent.edits) : each)) : shown;
  }, [itemsOf, answered, sent]);
  const more = dated.data?.more ?? noMore;
  const dockFrom = length === 1 ? "lg" : "xl";
  const docks = !useBelow(dockFrom);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const writes = useBlockWrites();
  const queryClient = useQueryClient();
  const { ask, dialog: scopeDialog } = useRepeatScope(today);
  const [undone, setUndone] = useState<string | null>(null);
  if (undone !== null && selected !== undone) setUndone(null);
  const record = useQuery({ ...recordQuery(blockType, selected ?? ""), enabled: selected !== null && selected !== undone });
  const deletedDay = record.data !== undefined && isDeletedDay(record.data.values);
  const opened = deletedDay ? undefined : record.data;
  const item = answered?.find((each) => selectedKey !== null && isBlockItem(each) && pieceKey(each) === selectedKey);
  const partId = item?.series !== undefined && item.series !== item.id ? item.id : null;
  const part = useQuery({ ...recordQuery(blockType, partId ?? ""), enabled: partId !== null }).data;
  const onPlaced = on === null || selectedKey === null ? null : placedOn(queryClient, dated.data, !dated.isFetching, on, selectedKey);
  const shut = on !== null && (dated.data === undefined || onPlaced === "away" || onPlaced === "gone");
  const [draftName, setDraftName] = useState({ key: "", name: "", error: null as string | null });
  if (draft && draftName.key !== draft.key) setDraftName({ key: draft.key, name: "", error: null });
  const block = useMemo<PanelBlock | null>(
    () =>
      selected
        ? shut
          ? null
          : blockOf(opened, partId === null ? undefined : part, item, on, timeZone)
        : draft && {
            id: null,
            key: draft.key,
            name: draftName.name,
            times: { start: draft.start, end: draft.end },
            color: draft.color,
            application: draft.application,
            contact: draft.contact,
            notes: draft.notes,
            rule: draftRule(draft),
          },
    [selected, shut, opened, partId, part, item, on, timeZone, draft, draftName.name],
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
    return block?.rule && ruleTimes
      ? { name: block.name, color: block.color, application: block.application, contact: block.contact, notes: block.notes, times: block.times, rule: block.rule, ruleTimes }
      : null;
  }, [opened, piece, block, timeZone]);
  const [drafted, setDrafted] = useState<{ key: string | null; edits: BlockEdits; fresh: number }>({ key: null, edits: {}, fresh: 0 });
  const draftKey = saved ? (block?.key ?? null) : null;
  if (drafted.key !== draftKey) setDrafted({ key: draftKey, edits: {}, fresh: drafted.fresh + 1 });
  const pending = useMemo(() => (saved && drafted.key === draftKey ? pendingEdits(saved, drafted.edits) : {}), [saved, drafted, draftKey]);
  const dirty = Object.keys(pending).length > 0;
  const [discarded, setDiscarded] = useState<string | null>(null);
  if (discarded !== null && block?.key !== discarded) setDiscarded(null);
  const unsaved = block !== null && block.key !== discarded && (dirty || holdsMore(block));
  const dirtyNow = useRef(unsaved);
  dirtyNow.current = unsaved;
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const unlessDraft = useCallback((go: () => void) => (dirtyNow.current ? setLeaving(() => go) : go()), []);
  const shownBlock = useMemo<PanelBlock | null>(() => {
    if (!block || !saved) return block;
    const { times, rule, ...values } = { ...(sent?.keys.includes(block.key) && sent.edits), ...drafted.edits };
    const shownTimes = times ?? block.times;
    return { ...block, ...values, times: shownTimes, rule: { ...(rule ?? saved.rule), at: shownTimes.start } };
  }, [block, saved, sent, drafted.edits]);
  const draftEdit = (edit: BlockEdits) => setDrafted((was) => ({ ...was, edits: { ...was.edits, ...edit } }));
  const dropEdits = () => setDrafted((was) => ({ ...was, edits: {}, fresh: was.fresh + 1 }));
  const latest = useRef({ draft, name: draftName.name });
  latest.current = { draft, name: draftName.name };
  const creating = useRef(new Map<string, DraftValues>());
  if (draft && creating.current.has(draft.key)) creating.current.set(draft.key, { ...draft, name: draftName.name });

  useBackKeepsPlace(router.history);
  const here = useCallback(() => router.state.location as { search: Search; state: { blockPanel?: boolean; blockDraft?: BlockDraft } }, [router]);
  const show = useCallback(
    (next: (current: Search) => Search, blockDraft?: BlockDraft) => {
      const { search: current, state } = here();
      const open = typeof current.block === "string" || state.blockDraft !== undefined;
      void navigate({ to: calendarPath, search: next, state: open ? keptPanel(blockDraft) : { blockPanel: true, blockDraft }, replace: open, resetScroll: false });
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
      state: keptPanel({ ...state.blockDraft, ...patch }),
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
  const pickView = (picked: CalendarView, on = picked === "day" ? blockDay : null) => {
    setSwitched(picked);
    void navigate({
      to: calendarPath,
      search: (current: Search) => ({ ...current, view: picked, ...(on && { day: on }) }),
      ...(selected !== null && { state: true as const }),
      replace: true,
      resetScroll: false,
    });
  };
  const head: CalendarHead = { openDay: length > 1 ? (on) => pickView("day", on) : undefined, openMore: press, adds: tasksShown, look: headLook };
  const sheet = useMemo(() => {
    if (!openDay) return null;
    const { chips, tasks } = headDays(items, [openDay.day], timeZone).get(openDay.day) ?? { chips: [], tasks: [] };
    const others = kinds.groups.flatMap((group): DayGroup[] => {
      const inGroup = chips.filter((item) => datedGroupOf(item, kinds.groups)?.key === group.key);
      return inGroup.length > 0 ? [{ key: group.key, label: group.label, items: inGroup }] : [];
    });
    return { tasks, others };
  }, [openDay, items, timeZone, kinds.groups]);
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, pagerOptions);
  const besideOf = (step: Step): BesideRange => {
    const at = pager.beside?.step === step ? pager.beside.at : daysAfter(start, step * length);
    const { settled } = pager;
    const drawn = settled === start || pager.beside?.at === at || (settled !== null && [-length, 0, length].some((by) => daysAfter(settled, by) === at));
    return { start: at, length, drawn };
  };
  const previous = useBesideRange(besideOf(-1), settings, timeZone, itemsOf);
  const next = useBesideRange(besideOf(1), settings, timeZone, itemsOf);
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
  const onDraft = useCallback(
    (times: BlockTimes) => unlessDraft(() => show(withoutBlock, { key: newId(), ...times, color: null, application: null, contact: null, notes: null, rule: null })),
    [show, unlessDraft],
  );
  const isOpen = useCallback(
    (shown: DatedItem) => {
      const { search: current } = here();
      return current.block === (shown.series ?? shown.id) && (shown.occurrence === undefined || current.on === shown.occurrence);
    },
    [here],
  );
  const followOccurrence = useCallback(
    (changed: DatedItem, written: EntityRecord | null, from: string, day?: string, onFollow?: (key: string) => void) => {
      if (!written || !isOpen(changed)) return;
      const opened = repeatingDay(written, from, timeZone, weekStart);
      onFollow?.(opened ? `${written.id}:${opened}` : written.id);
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
    async (changed: DatedItem, scope: OccurrenceScope, values: EntityValues, kind: ChangeKind, day?: string, onFollow?: (key: string) => void) => {
      const written = await writes.occurrence(changed, scope, values, kind);
      const moved = readReminder(values[startKey]);
      if (scope !== "day") followOccurrence(changed, written, moved ? reminderDay(moved, timeZone) : (changed.occurrence ?? today), day, onFollow);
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
    const closeUndone = (created: EntityRecord) => {
      if (here().search.block !== created.id) return;
      setUndone(created.id);
      close();
    };
    writes.create({ name: typed, ...setValues(current), ...blockValues(current, current.rule) }, closeUndone).then(
      (created) => {
        const edits = draftEdits(sent, creating.current.get(key) ?? sent);
        if (edits) writes.save(created.id, edits, created.values).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
        const { state } = here();
        if (state.blockDraft?.key !== key) return;
        void navigate({ to: calendarPath, search: (search: Search) => ({ ...search, block: created.id }), state: keptPanel(undefined), replace: true, resetScroll: false });
      },
      (error: unknown) => {
        creating.current.delete(key);
        setDraftName((was) => (was.key === key ? { ...was, error: errorMessage(error, copy.records.page.createError(copy.terms.block)) } : was));
      },
    );
  }

  function dropDraft(key: string) {
    unlessDraft(() => {
      latest.current = { draft: null, name: "" };
      if (here().state.blockDraft?.key === key) close();
    });
  }

  async function saveEdits() {
    if (!piece?.occurrence || !saved || !block) return;
    const edits = pending;
    const scope = await ask(piece, "save", scopesFor(piece.occurrence, today, edits));
    if (!scope) return;
    const { key } = block;
    let sending: Sent = { keys: [key], edits };
    setSent(sending);
    dropEdits();
    const followed = (next: string) => {
      sending = { keys: [key, next], edits };
      setSent(sending);
    };
    try {
      await changeOccurrence(piece, scope, editValues(saved, edits, scope), "changed", edits.times && follow(edits.times), followed);
      await writes.settled();
    } catch (error) {
      showErrorToast(error, copy.common.saveError);
      setDrafted((was) => (was.key === key ? { ...was, edits: { ...edits, ...was.edits }, fresh: was.fresh + 1 } : was));
    } finally {
      setSent((was) => (was === sending ? null : was));
    }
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

  async function saveValue(key: PanelKey, value: unknown): Promise<string | null> {
    if (!block) return null;
    if (key === "name" && (typeof value !== "string" || value.trim() === "")) return copy.fields.value.required(words.name);
    if (block.id === null) {
      if (key !== "name") keepDraft({ [key]: key === "notes" ? ((value as RichTextDoc | null) ?? null) : idOf(value) });
      return null;
    }
    if (piece) {
      if (saved) draftEdit({ [key]: value } as BlockEdits);
      return null;
    }
    await writes.save(block.id, { [key]: value }, baseOf(block));
    return null;
  }

  async function saveRule(next: Reminder): Promise<string | null> {
    if (!block) return null;
    if (block.id === null) {
      keepDraft({ rule: next });
      return null;
    }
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
    if (next?.isConnected) next.focus({ preventScroll: true });
    else if (focusLost()) (id ? blockButton(id) : null)?.focus({ preventScroll: true });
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
        (first(`[data-slot=calendar] button[data-item-type="${opened.type}"][data-item-id="${opened.id}"]`) ??
          first(`[data-slot=calendar] :is([data-slot=calendar-more], [data-slot=calendar-day-count])[data-day="${opened.day}"]`)));
    target?.focus({ preventScroll: true });
  }, [returned, answered]);

  const panelExit = useExit((docks && block === null) || null);
  const panelRead = useMemo(
    () =>
      answered && {
        tasks: new Map([...headDays(items, days, timeZone)].map(([on, { tasks }]) => [on, tasks])),
        blocks: answered.filter((each) => isBlockItem(each) && days.includes(each.day)).length,
      },
    [answered, items, days, timeZone],
  );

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
  const todayButton = (
    <Button variant="outline" onClick={() => unlessDraft(() => pager.to(length === 1 ? today : weekOf(today, settings.weekStart).from, goToday))}>
      {copy.common.when.today}
    </Button>
  );
  const stepButton = (by: Step) => (
    <IconButton
      label={by < 0 ? (length === 1 ? copy.calendar.previousDay : copy.calendar.previousWeek) : length === 1 ? copy.calendar.nextDay : copy.calendar.nextWeek}
      icon={by < 0 ? ChevronLeftIcon : ChevronRightIcon}
      variant="outline"
      size="icon"
      onClick={() => unlessDraft(() => pager.step(by))}
    />
  );
  const showProps = { groups: kinds.groups, hidden, onToggle: toggle, onShowAll: showAll };
  const create = { label: copy.records.page.new(copy.terms.block), onClick: newBlock };
  const tools = (
    <>
      {todayButton}
      <div data-joined="" className="flex max-md:me-auto">
        {stepButton(-1)}
        {stepButton(1)}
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
      <ShowMenu {...showProps} view={phone ? { view, onChange: pickView } : undefined} />
    </>
  );

  return (
    <Page title={phone ? range : copy.app.nav.calendar} documentTitle={[copy.app.nav.calendar]} layout="fill">
      <div className="border-b px-edge">
        <ToolbarShell phone={phone} create={create} tools={tools} />
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.calendar.loadError} error={failure} onRetry={() => void dated.refetch()} />
        </div>
      )}
      <WithSidePanel dockFrom={dockFrom} className="relative min-h-0">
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
            head={head}
          />
        </div>
        {panelExit.value && <CalendarPanel exit={panelExit.props} days={days} read={panelRead ?? null} adds={tasksShown} today={today} timeZone={timeZone} />}
        <BlockPanel
          block={shownBlock}
          timeZone={timeZone}
          draftName={draftName.name}
          draftError={draftName.error}
          onDraftName={(name) => draft && setDraftName({ key: draft.key, name, error: null })}
          onCommitDraft={commitDraft}
          onDropDraft={dropDraft}
          onValue={saveValue}
          onTimes={saveTimes}
          onRule={saveRule}
          draft={saved && { fresh: drafted.fresh, dirty, onSave: () => void saveEdits(), onCancel: dropEdits }}
          unsaved={unsaved}
          onDelete={() => void deleteOpen()}
          onClose={close}
          afterClose={afterPanel}
        />
      </WithSidePanel>
      {openDay && sheet && (
        <DayTasksSurface
          opened={openDay}
          title={dayName(openDay.day, today)}
          tasks={sheet.tasks}
          others={sheet.others}
          adds={tasksShown}
          today={today}
          timeZone={timeZone}
          onOpenChange={(open) => setOpenDay((was) => was && { ...was, open })}
        />
      )}
      {scopeDialog}
      <DiscardChangesDialog
        open={leaving !== null}
        onKeepEditing={() => setLeaving(null)}
        onDiscard={() => {
          flushSync(() => {
            setDiscarded(block?.key ?? null);
            dropEdits();
            setLeaving(null);
          });
          leaving?.();
        }}
      />
    </Page>
  );
}
