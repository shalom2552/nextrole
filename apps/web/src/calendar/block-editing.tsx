import {
  type BlockTimes,
  blockType,
  blockValues,
  type ChangeKind,
  copy,
  type DatedItem,
  endBeforeStartErrors,
  type EntityRecord,
  type EntityValues,
  entityTypeOf,
  isBlockItem,
  isCalendarDay,
  isDeletedDay,
  type OccurrenceScope,
  readReminder,
  type Reminder,
  reminderDay,
  type WeekStart,
  zonedWall,
} from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { focusLost } from "@/lib/focus-lost";
import { errorMessage } from "../api/client";
import { isGone } from "../api/query-client";
import type { DialogDraft, DialogHandle } from "../components/ResponsiveDialog";
import { recordQuery } from "../entities/api";
import { recordPath } from "../entities/paths";
import { SharedValue, useSharedValue } from "../lib/shared-value";
import { showErrorToast, showMessageToast, useUndoneCreates } from "../undo/undo";
import { type DatedWeek, itemValues, placedKind, placedOn, useBlockWrites } from "./api";
import { type BlockEdits, editValues, pendingEdits, type SavedBlock, scopesFor } from "./block-draft";
import { BlockPanel, type PanelBlock, type PanelKey } from "./BlockPanel";
import { type CalendarEdits, inSight, itemAfter, shownOnly } from "./Calendar";
import { clickSpan, nextHourSpan, pieceKey, spanTimes } from "./layout";
import {
  anySending,
  createValues,
  editsSince,
  failedDraft,
  holdsInput,
  type NewBlock,
  type NewBlockDraft,
  type NewBlockDrafts,
  startDraft,
  startedBeside,
  whenSent,
  withDraft,
  withoutDraft,
} from "./new-block";
import { addressFixed, baseOf, blockOf, draftValue, occurrenceTimes, panelOf, repeatingDay, startKey, withSaving } from "./panel-block";
import { calendarPath } from "./paths";
import { useRepeatScope } from "./RepeatScopeDialog";

declare module "@tanstack/history" {
  interface HistoryState {
    newBlock?: string;
  }
}

type Search = Record<string, unknown>;

const panelKeys = ["block", "on"];
const withoutBlock = ({ block: _, on: _on, ...rest }: Search): Search => rest;
const words = copy.records.blocks;

interface Saving {
  keys: readonly string[];
  edits: BlockEdits;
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

interface BlockEditingOptions {
  dated: { data: DatedWeek | undefined; isFetching: boolean };
  shown: readonly DatedItem[];
  days: readonly string[];
  today: string;
  timeZone: string;
  weekStart: WeekStart;
  hours: { from: number; to: number };
  snap: number;
}

type GridEdits = Pick<CalendarEdits, "draft" | "onDraft" | "onPlace" | "onLift" | "onDelete"> & {
  selected: string | null;
  onOpen: (item: DatedItem) => void;
};

export interface BlockEditing {
  items: readonly DatedItem[];
  grid: GridEdits;
  open: boolean;
  unsaved: boolean;
  blockDay: string | null;
  create: { id: string; onClick: () => void };
  leavePanel: (go: () => void) => void;
  panel: ReactNode;
  dialog: ReactNode;
}

export function useBlockEditing({ dated, shown, days, today, timeZone, weekStart, hours, snap }: BlockEditingOptions): BlockEditing {
  const router = useRouter();
  const navigate = useNavigate();
  const search = useLocation({ select: (location): Search => location.search });
  const marker = useLocation({ select: (location) => location.state.newBlock ?? null });
  const [newBlocks] = useState(() => new SharedValue<NewBlockDrafts>(new Map()));
  const stored = useSharedValue(newBlocks);
  const draft = marker === null ? null : (stored.get(marker) ?? null);
  const selected = typeof search.block === "string" ? search.block : null;
  const on = selected !== null && isCalendarDay(search.on) ? search.on : null;
  const selectedKey = selected !== null && on !== null ? `${selected}:${on}` : selected;
  const answered = dated.data?.items;
  const [saving, setSaving] = useState<Saving | null>(null);
  const items = useMemo(() => (saving ? shown.map((each) => (isBlockItem(each) && saving.keys.includes(pieceKey(each)) ? withSaving(each, saving.edits) : each)) : shown), [shown, saving]);
  const writes = useBlockWrites();
  const queryClient = useQueryClient();
  const seriesOf = useCallback((of: DatedItem) => queryClient.ensureQueryData(recordQuery(blockType, of.series ?? of.id)), [queryClient]);
  const seriesName = useCallback(
    async (of: DatedItem) => {
      const { name } = (await seriesOf(of)).values;
      return typeof name === "string" ? name : of.title;
    },
    [seriesOf],
  );
  const { ask, dialog } = useRepeatScope(today, seriesName);
  const withdrawn = useUndoneCreates();
  const undone = selected !== null && withdrawn.has(selected);
  const record = useQuery({ ...recordQuery(blockType, selected ?? ""), enabled: selected !== null && !undone });
  const deletedDay = record.data !== undefined && isDeletedDay(record.data.values);
  const opened = deletedDay ? undefined : record.data;
  const item = answered?.find((each) => selectedKey !== null && isBlockItem(each) && pieceKey(each) === selectedKey);
  const onPlaced = on === null || selectedKey === null ? null : placedOn(queryClient, dated.data, !dated.isFetching, on, selectedKey);
  const shut = on !== null && (dated.data === undefined || onPlaced === "away" || onPlaced === "gone");
  const block = useMemo<PanelBlock | null>(() => (selected ? (shut ? null : blockOf(opened, item, on, timeZone)) : draft && panelOf(draft)), [selected, shut, opened, item, on, timeZone, draft]);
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
  const shownBlock = useMemo<PanelBlock | null>(() => {
    if (!block || !saved) return block;
    const { times, rule, ...values } = { ...(saving?.keys.includes(block.key) && saving.edits), ...drafted.edits };
    const shownTimes = times ?? block.times;
    return { ...block, ...values, times: shownTimes, rule: { ...(rule ?? saved.rule), at: shownTimes.start } };
  }, [block, saved, saving, drafted.edits]);
  const draftEdit = (edit: BlockEdits) => setDrafted((was) => ({ ...was, edits: { ...was.edits, ...edit } }));
  const dropEdits = () => setDrafted((was) => ({ ...was, edits: {}, fresh: was.fresh + 1 }));
  const panel = useRef<DialogHandle>(null);
  const leavePanel = useCallback((go: () => void) => (panel.current ? panel.current.leave(go) : go()), []);

  const here = useCallback(() => router.state.location as { search: Search; state: { panel?: string[]; newBlock?: string } }, [router]);
  const show = useCallback(
    (next: (current: Search) => Search, newBlock?: string) => {
      const { search: current, state } = here();
      const open = typeof current.block === "string" || state.newBlock !== undefined;
      void navigate({ to: calendarPath, search: next, state: open ? (was) => ({ ...was, newBlock }) : { panel: panelKeys, newBlock }, replace: open, resetScroll: false });
    },
    [here, navigate],
  );
  const close = useCallback(() => {
    if (here().state.panel) router.history.back({ ignoreBlocker: true });
    else void navigate({ to: calendarPath, search: withoutBlock, state: {}, replace: true, resetScroll: false });
  }, [here, navigate, router]);
  const follow = (times: BlockTimes) => {
    const moved = zonedWall(times.start, timeZone).day;
    return days.includes(moved) ? undefined : moved;
  };

  const unsaved = draft ? draft.sent === null && holdsInput(draft.block) : dirty;
  const sends = { sending: anySending(stored), sent: () => whenSent(newBlocks) };
  const panelDraft: DialogDraft = draft
    ? { unsaved, save: commitNew, discard: () => newBlocks.set(withoutDraft(newBlocks.get(), draft.block.key)), ...sends }
    : { unsaved, save: () => false, discard: dropEdits, ...sends };
  const blockDay = block ? (on ?? zonedWall(block.times.start, timeZone).day) : null;
  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (isBlockItem(opened)) {
        leavePanel(() => show((current) => ({ ...withoutBlock(current), block: opened.series ?? opened.id, ...(opened.occurrence && { on: opened.occurrence }) })));
        return;
      }
      const type = entityTypeOf(opened.type);
      if (type) void navigate({ to: recordPath(type, opened.id) });
    },
    [navigate, show, leavePanel],
  );
  const onDraft = useCallback(
    (times: BlockTimes) =>
      leavePanel(() => {
        const started = startDraft(times);
        newBlocks.set(startedBeside(newBlocks.get(), started));
        show(withoutBlock, started.block.key);
      }),
    [show, newBlocks, leavePanel],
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
  const seriesRule = useCallback(async (of: DatedItem) => readReminder((await seriesOf(of)).values[startKey]), [seriesOf]);
  const onPlace = useCallback(
    (placed: DatedItem, times: BlockTimes) => {
      if (placed.occurrence === undefined) {
        writes.place(placed, times);
        return undefined;
      }
      const moved = Date.parse(times.start) !== Date.parse(placed.at ?? "");
      return ask(placed, moved ? "move" : "resize").then((scope) => {
        if (!scope) return false;
        const send = async () => changeOccurrence(placed, scope, moved ? blockValues(times, scope === "day" ? null : await seriesRule(placed)) : { end: times.end }, placedKind(placed, times));
        send().catch((error: unknown) => showErrorToast(error, moved ? words.moveError(placed.title) : words.timeError(placed.title)));
        return true;
      });
    },
    [writes, ask, changeOccurrence, seriesRule],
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

  const shownDraft = () => (marker === null ? undefined : newBlocks.get().get(marker));
  const putDraft = (next: NewBlockDraft) => newBlocks.set(withDraft(newBlocks.get(), next));

  function commitNew(): boolean {
    const now = shownDraft();
    if (!now || now.sent !== null) return true;
    const name = now.block.name.trim();
    if (name === "") return false;
    const named = { ...now.block, name };
    const { key } = named;
    putDraft({ ...now, sent: named, error: null });
    writes.create(createValues(named)).then(
      (created) => {
        const current = newBlocks.get().get(key);
        if (!current) return;
        const edits = editsSince(named, current.block);
        if (edits) writes.save(created.id, edits, created.values).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
        if (here().state.newBlock !== key) return newBlocks.set(withoutDraft(newBlocks.get(), key));
        putDraft({ ...current, created: created.id });
        const opens = repeatingDay(created, zonedWall(named.start, timeZone).day, timeZone, weekStart);
        void navigate({
          to: calendarPath,
          search: (search: Search) => ({ ...search, block: created.id, ...(opens && { on: opens }) }),
          state: (was) => ({ ...was, newBlock: undefined }),
          replace: true,
          resetScroll: false,
        });
      },
      (error: unknown) => {
        const current = newBlocks.get().get(key);
        if (current) putDraft({ ...current, sent: null, error: errorMessage(error, copy.records.page.createError(copy.terms.block)) });
      },
    );
    return true;
  }

  function editNew(patch: Partial<NewBlock>, nextDay?: string) {
    const now = shownDraft();
    if (!now) return;
    const block = { ...now.block, ...patch };
    putDraft({ ...now, block, ...(patch.name !== undefined && { error: null }) });
    if (nextDay) void navigate({ to: calendarPath, search: (current: Search) => ({ ...current, day: nextDay }), state: true, replace: true, resetScroll: false });
    const late = editsSince(now.block, block);
    if (now.created !== null && late) writes.save(now.created, late, createValues(now.block)).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
  }

  async function saveEdits() {
    if (!piece?.occurrence || !saved || !block) return;
    const edits = pending;
    const scope = await ask(piece, "save", scopesFor(piece.occurrence, today, edits));
    if (!scope) return;
    const { key } = block;
    let sending: Saving = { keys: [key], edits };
    setSaving(sending);
    dropEdits();
    const followed = (next: string) => {
      sending = { keys: [key, next], edits };
      setSaving(sending);
    };
    try {
      await changeOccurrence(piece, scope, editValues(saved, edits, scope), "changed", edits.times && follow(edits.times), followed);
      await writes.settled();
    } catch (error) {
      showErrorToast(error, copy.common.saveError);
      setDrafted((was) => (was.key === key ? { ...was, edits: { ...edits, ...was.edits }, fresh: was.fresh + 1 } : was));
    } finally {
      setSaving((was) => (was === sending ? null : was));
    }
  }

  async function saveTimes(times: BlockTimes): Promise<string | null> {
    if (!block) return null;
    const refused = Object.values(endBeforeStartErrors(blockType, blockValues(times)))[0];
    if (refused && (block.id === null || piece)) return refused;
    if (block.id === null) {
      editNew(times, follow(times));
      return null;
    }
    if (piece) {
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
      editNew(draftValue(key, value));
      return null;
    }
    if (piece && (key === "name" || key === "color")) {
      if (saved) draftEdit({ [key]: value } as BlockEdits);
      return null;
    }
    if (piece) {
      await writes.occurrence(piece, "all", { [key]: value });
      return null;
    }
    await writes.save(block.id, { [key]: value }, baseOf(block));
    return null;
  }

  async function saveRule(next: Reminder): Promise<string | null> {
    if (!block) return null;
    if (block.id === null) {
      editNew({ rule: next });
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
  const createId = useId();
  async function deleteOpen() {
    if (!block?.id) return;
    const { id, key } = block;
    const scope = piece ? await ask(piece, "delete") : null;
    if (piece && !scope) return;
    const button = blockButton(key);
    const next = button ? itemAfter(button, scope === "day" ? undefined : id) : undefined;
    focusAfterClose.current = next && inSight(next) ? next : null;
    close();
    if (piece && scope) writes.occurrence(piece, scope, null).catch(() => {});
    else writes.remove(id, baseOf(block));
  }

  function afterPanel(id: string | null) {
    const next = focusAfterClose.current;
    focusAfterClose.current = null;
    if (next?.isConnected) next.focus({ preventScroll: true });
    else if (focusLost()) (id ? blockButton(id) : document.getElementById(createId))?.focus({ preventScroll: true });
  }

  const failed = failedDraft(stored, marker);
  const failedKey = failed?.key ?? null;
  const failedDay = failed ? zonedWall(failed.start, timeZone).day : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `marker` runs it again once a panel that held it back with a question has closed.
  useEffect(() => {
    if (failedKey === null || failedDay === null) return;
    leavePanel(() => show((current) => ({ ...withoutBlock(current), day: failedDay }), failedKey));
  }, [failedKey, failedDay, marker, leavePanel, show]);

  const gone = selected !== null && (undone || isGone(record.error) || deletedDay);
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

  const revealed = selectedKey ?? draft?.block.key ?? null;
  const placed = block !== null && (selected === null || item !== undefined);
  useEffect(() => {
    if (revealed === null || !placed) return;
    const frame = requestAnimationFrame(() => reveal(selectedKey ? `[data-slot=calendar-item][data-item-id="${selectedKey}"]` : "[data-slot=calendar-draft]"));
    return () => cancelAnimationFrame(frame);
  }, [revealed, placed, selectedKey]);

  const draftStart = draft?.block.start;
  const draftEnd = draft?.block.end;
  const draftTimes = useMemo(() => (draftStart && draftEnd ? { start: draftStart, end: draftEnd } : null), [draftStart, draftEnd]);

  return {
    items,
    grid: { selected: selectedKey, draft: draftTimes, onOpen, onDraft, onPlace, onLift: writes.pause, onDelete },
    open: block !== null,
    unsaved,
    blockDay,
    create: { id: createId, onClick: newBlock },
    leavePanel,
    panel: (
      <BlockPanel
        ref={panel}
        block={shownBlock}
        fieldsKey={[...stored.values()].find((each) => each.created !== null && each.created === shownBlock?.id)?.block.key ?? shownBlock?.key}
        timeZone={timeZone}
        nameError={draft?.error ?? null}
        onName={(name) => editNew({ name })}
        onCommitName={commitNew}
        onValue={saveValue}
        onTimes={saveTimes}
        onRule={saveRule}
        draft={panelDraft}
        edits={saved && { fresh: drafted.fresh, dirty, onSave: () => void saveEdits(), onCancel: dropEdits }}
        onDelete={() => void deleteOpen()}
        onClose={close}
        afterClose={afterPanel}
      />
    ),
    dialog,
  };
}
