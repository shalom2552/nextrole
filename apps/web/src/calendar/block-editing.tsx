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
  isDetachedDay,
  type OccurrenceScope,
  readReminder,
  type Reminder,
  reminderDay,
  type WeekStart,
  zonedWall,
} from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isGone, loadFailure } from "../api/query-client";
import { recordQuery } from "../entities/api";
import { recordPath } from "../entities/paths";
import { showErrorToast } from "../undo/undo";
import { type DatedWeek, itemValues, placedKind, placedOn, useBlockWrites } from "./api";
import { type BlockEdits, editValues, hasScopedEdits, pendingEdits, type SavedBlock, scopesFor, wholeEdits } from "./block-draft";
import { BlockPanel, type PanelBlock, type PanelKey } from "./BlockPanel";
import { blockButton, type Search, useBlockRoute, useGoneClose, useRevealed, withoutBlock } from "./block-route";
import { type CalendarEdits, inSight, itemAfter } from "./Calendar";
import { clickSpan, nextHourSpan, pieceKey, spanTimes } from "./layout";
import { createValues, editsSince, holdsInput, type NewBlock, startDraft } from "./new-block";
import { addressFixed, baseOf, blockOf, draftValue, occurrenceTimes, panelOf, repeatingDay, routinePartId, startKey, withSaving } from "./panel-block";
import { calendarPath } from "./paths";
import { useRepeatScope } from "./RepeatScopeDialog";

const words = copy.records.blocks;

interface Saving {
  keys: readonly string[];
  edits: BlockEdits;
}

interface OpenBlock {
  block: PanelBlock;
  piece: DatedItem | null;
  saved: SavedBlock | null;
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
  addOn: (day: string) => void;
  leavePanel: (go: () => void) => void;
  panel: ReactNode;
  dialog: ReactNode;
}

export function useBlockEditing({ dated, shown, days, today, timeZone, weekStart, hours, snap }: BlockEditingOptions): BlockEditing {
  const navigate = useNavigate();
  const writes = useBlockWrites();
  const route = useBlockRoute<NewBlock>({
    to: calendarPath,
    create: async (named) => {
      const created = await writes.create(createValues(named));
      const opens = repeatingDay(created, zonedWall(named.start, timeZone).day, timeZone, weekStart);
      return { id: created.id, search: opens ? { on: opens } : {} };
    },
    late: (id, sent, now) => {
      const edits = editsSince(sent, now);
      if (edits) writes.save(id, edits, createValues(sent)).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
    },
    reopenAt: (failed) => ({ day: zonedWall(failed.start, timeZone).day }),
  });
  const { search, selected, draft, here, show, close, go, leavePanel } = route;
  const on = selected !== null && isCalendarDay(search.on) ? search.on : null;
  const selectedKey = selected !== null && on !== null ? `${selected}:${on}` : selected;
  const answered = dated.data?.items;
  const [saving, setSaving] = useState<Saving | null>(null);
  const items = useMemo(() => (saving ? shown.map((each) => (isBlockItem(each) && saving.keys.includes(pieceKey(each)) ? withSaving(each, saving.edits) : each)) : shown), [shown, saving]);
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
  const record = useQuery({ ...recordQuery(blockType, selected ?? ""), enabled: selected !== null });
  const deletedDay = record.data !== undefined && isDeletedDay(record.data.values);
  const opened = deletedDay ? undefined : record.data;
  const item = answered?.find((each) => selectedKey !== null && isBlockItem(each) && pieceKey(each) === selectedKey);
  const partId = routinePartId(item);
  const part = useQuery({ ...recordQuery(blockType, partId ?? ""), enabled: partId !== null });
  const ownPart = partId !== null ? part.data : undefined;
  const onPlaced = on === null || selectedKey === null ? null : placedOn(queryClient, dated.data, !dated.isFetching, on, selectedKey);
  const shut = on !== null && (dated.data === undefined || onPlaced === "away" || onPlaced === "gone");
  const loadError = selected !== null && !shut && !isGone(record.error) ? (loadFailure(record) ?? (partId !== null ? loadFailure(part) : null)) : null;
  const loading = selected !== null && !shut && loadError === null && (opened === undefined || (partId !== null && ownPart === undefined));
  const retryLoad = () => {
    if (loadFailure(record)) void record.refetch();
    if (partId !== null && loadFailure(part)) void part.refetch();
  };
  const block = useMemo<PanelBlock | null>(
    () => (selected ? (shut ? null : blockOf(opened, item, on, timeZone, ownPart)) : draft && panelOf(draft)),
    [selected, shut, opened, item, on, timeZone, ownPart, draft],
  );
  const piece = useMemo<DatedItem | null>(
    () =>
      on === null || block?.id == null
        ? null
        : (item ?? {
            type: blockType.slug,
            id: block.id,
            title: block.name,
            field: startKey,
            day: on,
            at: block.times.start,
            end: block.times.end,
            color: block.color,
            occurrence: on,
            ...(block.routine && { routine: true as const }),
          }),
    [on, block, item],
  );
  const fixedAddress = selected === null ? null : addressFixed(opened, { on, placed: onPlaced, today, timeZone, weekStart });
  const saved = useMemo<SavedBlock | null>(() => {
    const ruleTimes = opened && piece?.occurrence ? occurrenceTimes(opened, piece.occurrence, timeZone) : null;
    return block?.rule && !block.routine && ruleTimes ? { name: block.name, color: block.color, times: block.times, rule: block.rule, ruleTimes, links: block.links, notes: block.notes } : null;
  }, [opened, piece, block, timeZone]);
  const [followed, setFollowed] = useState<ReadonlyMap<string, string>>(new Map());
  const [fromRoutine, setFromRoutine] = useState<ReadonlySet<string>>(new Set());
  const [drafted, setDrafted] = useState<{ key: string | null; edits: BlockEdits; fresh: number }>({ key: null, edits: {}, fresh: 0 });
  const draftKey = saved ? (block?.key ?? null) : null;
  if (drafted.key !== draftKey) setDrafted({ key: draftKey, edits: {}, fresh: drafted.fresh + 1 });
  const pending = useMemo(() => (saved && drafted.key === draftKey ? pendingEdits(saved, drafted.edits) : {}), [saved, drafted, draftKey]);
  const draftNameError = saved && drafted.key === draftKey && drafted.edits.name !== undefined && drafted.edits.name.trim() === "" ? copy.fields.value.required(words.name) : null;
  const draftTimesError = saved && drafted.key === draftKey && drafted.edits.times ? (Object.values(endBeforeStartErrors(blockType, blockValues(drafted.edits.times)))[0] ?? null) : null;
  const draftInvalid = draftNameError !== null || draftTimesError !== null;
  const dirty = Object.keys(pending).length > 0;
  const shownBlock = useMemo<PanelBlock | null>(() => {
    if (!block || !saved) return block;
    const { times, rule, ...values } = { ...(saving?.keys.includes(block.key) && saving.edits), ...drafted.edits };
    const shownTimes = times ?? block.times;
    return { ...block, ...values, times: shownTimes, rule: { ...(rule ?? saved.rule), at: shownTimes.start } };
  }, [block, saved, saving, drafted.edits]);
  const lastOpen = useRef<OpenBlock | null>(null);
  useLayoutEffect(() => {
    if (block) lastOpen.current = { block, piece, saved };
  });
  const openBlock = (): OpenBlock | null => (block ? { block, piece, saved } : lastOpen.current);
  const draftEdit = (edit: BlockEdits) => setDrafted((was) => ({ ...was, edits: { ...was.edits, ...edit } }));
  const dropEdits = () => setDrafted((was) => ({ ...was, edits: {}, fresh: was.fresh + 1 }));
  const follow = (times: BlockTimes) => {
    const moved = zonedWall(times.start, timeZone).day;
    return days.includes(moved) ? undefined : moved;
  };

  const panelDraft = route.panelDraft(holdsInput, { unsaved: dirty, discard: dropEdits });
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
  const { startNew } = route;
  const onDraft = useCallback((times: BlockTimes) => startNew(startDraft(times)), [startNew]);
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
      go((current) => ({ ...withoutBlock(current), ...(day && { day }), block: written.id, ...(opened && { on: opened }) }));
    },
    [isOpen, go, timeZone, weekStart],
  );
  const changeOccurrence = useCallback(
    async (changed: DatedItem, scope: OccurrenceScope, values: EntityValues, kind: ChangeKind, day?: string, onFollow?: (key: string) => void, whole?: EntityValues) => {
      const written = await writes.occurrence(changed, scope, values, kind, whole);
      const moved = readReminder(values[startKey]);
      if (scope !== "day" || (written && isDetachedDay(changed, written))) followOccurrence(changed, written, moved ? reminderDay(moved, timeZone) : (changed.occurrence ?? today), day, onFollow);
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
  const addOn = useCallback(
    (start: string) => {
      const now = zonedWall(new Date().toISOString(), timeZone).minutes;
      onDraft(spanTimes(start === today ? nextHourSpan(start, now) : clickSpan(start, hours.from, snap), timeZone));
    },
    [onDraft, timeZone, today, hours.from, snap],
  );
  const newBlock = () => addOn(days.includes(today) ? today : (days[0] ?? today));

  function editNew(patch: Partial<NewBlock>, nextDay?: string) {
    route.editNew(patch);
    if (nextDay) go((current) => ({ ...current, day: nextDay }));
  }

  async function saveEdits() {
    if (!piece?.occurrence || !saved || !block || draftInvalid) return;
    const edits = pending;
    const scoped = hasScopedEdits(edits);
    const whole = wholeEdits(edits);
    const hasWhole = Object.keys(whole).length > 0;
    const scope = scoped ? await ask(piece, "save", scopesFor(piece.occurrence, today, edits), hasWhole ? copy.calendar.repeatScope.saveMixedNote : undefined) : "all";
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
      if (scoped) {
        await changeOccurrence(piece, scope, editValues(saved, edits, scope), "changed", edits.times && follow(edits.times), followed, scope === "day" && hasWhole ? whole : undefined);
      } else if (hasWhole) {
        await writes.occurrence(piece, "all", whole, "changed");
      }
      await writes.settled();
    } catch (error) {
      showErrorToast(error, copy.common.saveError);
      setDrafted((was) => (was.key === key ? { ...was, edits: { ...edits, ...was.edits }, fresh: was.fresh + 1 } : was));
    } finally {
      setSaving((was) => (was === sending ? null : was));
    }
  }

  async function saveTimes(times: BlockTimes): Promise<string | null> {
    const at = openBlock();
    if (!at) return null;
    const { block, piece, saved } = at;
    if (piece && !piece.routine) {
      if (saved) draftEdit({ times });
      return null;
    }
    const refused = Object.values(endBeforeStartErrors(blockType, blockValues(times)))[0];
    if (refused && (block.id === null || piece)) return refused;
    if (block.id === null) {
      editNew(times, follow(times));
      return null;
    }
    if (piece?.routine) {
      await changeOccurrence(piece, "day", blockValues(times), "edited", follow(times), keepRoutineFields(block.key));
      return null;
    }
    await writes.save(block.id, blockValues(times), baseOf(block));
    const moved = follow(times);
    if (moved) go((current) => ({ ...current, day: moved }));
    return null;
  }

  async function saveValue(key: PanelKey, value: unknown): Promise<string | null> {
    const at = openBlock();
    if (!at) return null;
    const { block, piece, saved } = at;
    if (piece && !piece.routine) {
      if (saved) draftEdit(draftValue(key, value) as BlockEdits);
      return null;
    }
    if (key === "name" && (typeof value !== "string" || value.trim() === "")) return copy.fields.value.required(words.name);
    if (block.id === null) {
      editNew(draftValue(key, value));
      return null;
    }
    if (piece?.routine) {
      await changeOccurrence(piece, "day", { [key]: value }, "edited", undefined, keepRoutineFields(block.key));
      return null;
    }
    await writes.save(block.id, { [key]: value }, baseOf(block));
    return null;
  }

  async function saveRule(next: Reminder): Promise<string | null> {
    const at = openBlock();
    if (!at) return null;
    const { block, piece, saved } = at;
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

  function fieldsKeyOf(shown: PanelBlock | null): string | undefined {
    if (!shown) return undefined;
    return followed.get(shown.key) ?? route.draftKeyOf(shown.id) ?? shown.key;
  }

  function keepFields(from: string) {
    const kept = followed.get(from) ?? from;
    return (next: string) => setFollowed((was) => new Map(was).set(next, kept));
  }

  function keepRoutineFields(from: string) {
    const keep = keepFields(from);
    return (next: string) => {
      keep(next);
      setFromRoutine((was) => new Set(was).add(next));
    };
  }

  const panelBlock = shownBlock && fromRoutine.has(shownBlock.key) && !shownBlock.routine ? { ...shownBlock, routine: "ended" as const } : shownBlock;

  const { focusAfterClose, createId, afterPanel } = route;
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

  useGoneClose(selected !== null && (isGone(record.error) || deletedDay), selected, block?.id, close);

  const fixing = fixedAddress !== null;
  const dropping = fixedAddress === "drop";
  const fixedOn = fixedAddress === "drop" ? null : (fixedAddress?.on ?? null);
  const fixedDay = fixedAddress === "drop" ? null : (fixedAddress?.day ?? null);
  useEffect(() => {
    if (!fixing) return;
    go(dropping ? withoutBlock : ({ on: _, ...current }: Search) => ({ ...current, ...(fixedOn && { on: fixedOn }), ...(fixedDay && { day: fixedDay }) }));
  }, [fixing, dropping, fixedOn, fixedDay, go]);

  useRevealed(selectedKey, draft?.block.key ?? null, block !== null && (selected === null || item !== undefined));

  const draftStart = draft?.block.start;
  const draftEnd = draft?.block.end;
  const draftTimes = useMemo(() => (draftStart && draftEnd ? { start: draftStart, end: draftEnd } : null), [draftStart, draftEnd]);

  return {
    items,
    grid: { selected: selectedKey, draft: draftTimes, onOpen, onDraft, onPlace, onLift: writes.pause, onDelete },
    open: block !== null,
    unsaved: panelDraft.unsaved,
    blockDay,
    create: { id: createId, onClick: newBlock },
    addOn,
    leavePanel,
    panel: (
      <BlockPanel
        ref={route.panel}
        block={panelBlock}
        fieldsKey={fieldsKeyOf(panelBlock)}
        timeZone={timeZone}
        loading={loading}
        loadError={loadError}
        onRetry={retryLoad}
        nameError={draft?.error ?? draftNameError}
        timesError={draftTimesError}
        onName={(name) => editNew({ name })}
        onCommitName={route.commitNew}
        onValue={saveValue}
        onTimes={saveTimes}
        onRule={saveRule}
        draft={panelDraft}
        edits={saved && { fresh: drafted.fresh, dirty, invalid: draftInvalid, wholeOnly: dirty && !hasScopedEdits(pending), onSave: () => void saveEdits(), onCancel: dropEdits }}
        onDelete={() => void deleteOpen()}
        onClose={close}
        afterClose={afterPanel}
      />
    ),
    dialog,
  };
}
