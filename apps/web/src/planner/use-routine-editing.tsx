import { type BlockTimes, copy, type DatedItem, type RoutineBlock, type RoutineEdits, type RoutineValues, routineEdits, routineTimes, type WeekStart, weekdayOf, zonedWall } from "@nextrole/shared";
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { blockButton, useBlockRoute, useGoneClose, useRevealed, withoutBlock } from "../calendar/block-route";
import { type CalendarEdits, inSight, itemAfter } from "../calendar/Calendar";
import { clickSpan, spanTimes } from "../calendar/layout";
import { type DraftBlock, draftOf } from "../calendar/new-block";
import { newId } from "../lib/new-id";
import { showErrorToast } from "../undo/undo";
import { useRoutineWrites } from "./api";
import { plannerPath } from "./paths";
import { addStart, clocksOf, firstDayOf, placedEdits, routineItems } from "./routine-items";
import { type RoutineKey, RoutinePanel, type RoutinePanelBlock } from "./RoutinePanel";

interface RoutineDraft extends DraftBlock {
  color: string | null;
  days: number[];
}

interface RoutineEditingOptions {
  routine: readonly RoutineBlock[] | undefined;
  days: readonly string[];
  today: string;
  timeZone: string;
  weekStart: WeekStart;
  hours: { from: number; to: number };
  snap: number;
}

type GridEdits = Pick<CalendarEdits, "draft" | "onDraft" | "onPlace" | "canLand" | "onLift" | "onDelete"> & {
  selected: string | null;
  onOpen: (item: DatedItem) => void;
};

export interface RoutineEditing {
  items: readonly DatedItem[];
  grid: GridEdits;
  create: { id: string; onClick: () => void };
  addOn: (day: string) => void;
  open: boolean;
  openDays: readonly string[];
  leave: (go: () => void) => void;
  panel: ReactNode;
}

const words = copy.records.blocks;
const noBlocks: readonly RoutineBlock[] = [];
const noDays: readonly string[] = [];

export function useRoutineEditing({ routine, days, today, timeZone, weekStart, hours, snap }: RoutineEditingOptions): RoutineEditing {
  const writes = useRoutineWrites();
  const valuesOf = useCallback(({ name, color, start, end, days: weekdays }: RoutineDraft): RoutineValues => ({ name, color, ...clocksOf({ start, end }, timeZone), days: weekdays }), [timeZone]);
  const route = useBlockRoute<RoutineDraft>({
    to: plannerPath,
    create: async (named) => ({ id: (await writes.create(valuesOf(named))).id }),
    late: (id, sent, now) => {
      const was = valuesOf(sent);
      const edits = routineEdits(was, valuesOf(now));
      if (edits) writes.save({ id, ...was }, edits, "edited").catch((error: unknown) => showErrorToast(error, copy.common.saveError));
    },
  });
  const { selected, draft, show, close, leavePanel, startNew, focusAfterClose } = route;
  const blocks = routine ?? noBlocks;
  const block = blocks.find((each) => each.id === selected) ?? null;
  const items = useMemo(() => routineItems(blocks, days, timeZone), [blocks, days, timeZone]);

  const shown = useMemo<RoutinePanelBlock | null>(() => {
    if (selected) return block && { id: block.id, key: block.id, name: block.name, color: block.color, days: block.days, times: routineTimes(block, firstDayOf(block.days, days) ?? today, timeZone) };
    if (!draft) return null;
    const { key, name, color, days: weekdays, start, end } = draft.block;
    return { id: null, key, name, color, days: weekdays, times: { start, end } };
  }, [selected, block, draft, days, today, timeZone]);
  const draftDay = draft && zonedWall(draft.block.start, timeZone).day;
  const openDays = useMemo(() => (selected ? items.filter((item) => item.id === selected).map((item) => item.day) : draftDay ? [draftDay] : noDays), [selected, items, draftDay]);

  const onOpen = useCallback((opened: DatedItem) => leavePanel(() => show((current) => ({ ...withoutBlock(current), block: opened.id }))), [leavePanel, show]);
  const onDraft = useCallback(
    (times: BlockTimes) => startNew(draftOf({ key: newId(), name: "", color: null, ...times, days: [weekdayOf(zonedWall(times.start, timeZone).day)] })),
    [startNew, timeZone],
  );
  const onPlace = useCallback(
    (placed: DatedItem, times: BlockTimes) => {
      const moving = blocks.find((each) => each.id === placed.id);
      const edits = moving ? placedEdits(moving, placed, times, timeZone) : "taken";
      if (edits === "taken") return Promise.resolve(false);
      if (!moving || !edits) return undefined;
      const moved = edits.start !== undefined || edits.days !== undefined;
      writes.save(moving, edits, moved ? "moved" : "resized").catch((error: unknown) => showErrorToast(error, moved ? words.moveError(placed.title) : words.timeError(placed.title)));
      return undefined;
    },
    [blocks, timeZone, writes],
  );
  const canLand = useCallback((item: DatedItem, day: string) => !blocks.find((each) => each.id === item.id)?.days.includes(weekdayOf(day)), [blocks]);
  const onDelete = useCallback(
    (deleted: DatedItem) => {
      const gone = blocks.find((each) => each.id === deleted.id);
      if (!gone) return false;
      writes.remove(gone);
      return true;
    },
    [blocks, writes],
  );
  const addOn = useCallback((day: string) => onDraft(spanTimes(clickSpan(day, addStart(blocks, day, hours), snap), timeZone)), [onDraft, blocks, hours, snap, timeZone]);

  const lastOpen = useRef<RoutineBlock | null>(null);
  useLayoutEffect(() => {
    if (block) lastOpen.current = block;
  });
  const editing = () => (selected ? block : draft ? null : lastOpen.current);
  const save = async (edits: RoutineEdits, to = block) => {
    if (to) await writes.save(to, edits, "edited");
  };

  async function saveValue(key: RoutineKey, value: unknown): Promise<string | null> {
    if (key === "name" && (typeof value !== "string" || value.trim() === "")) return copy.fields.value.required(words.name);
    const text = typeof value === "string" ? value : null;
    const edits = key === "name" ? { name: text ?? "" } : { color: text };
    const to = editing();
    if (to) await save(edits, to);
    else route.editNew(edits);
    return null;
  }

  async function saveTimes(times: BlockTimes): Promise<string | null> {
    const to = editing();
    if (!to) route.editNew(times);
    else {
      const edits = routineEdits(to, clocksOf(times, timeZone));
      if (edits) await save(edits, to);
    }
    return null;
  }

  function saveDays(weekdays: number[]) {
    if (selected) {
      save({ days: weekdays }).catch((error: unknown) => showErrorToast(error, copy.common.saveError));
      return;
    }
    if (!draft) return;
    const on = weekdays.includes(weekdayOf(zonedWall(draft.block.start, timeZone).day)) ? null : firstDayOf(weekdays, days);
    route.editNew({ days: weekdays, ...(on && routineTimes(valuesOf(draft.block), on, timeZone)) });
  }

  function deleteOpen() {
    if (!block) return;
    const button = blockButton(block.id);
    const next = button ? itemAfter(button, block.id) : undefined;
    focusAfterClose.current = next && inSight(next) ? next : null;
    writes.remove(block);
  }

  useGoneClose(selected !== null && routine !== undefined && block === null, selected, shown?.id, close);
  useRevealed(selected, draft?.block.key ?? null, shown !== null && (selected === null || items.some((item) => item.id === selected)));

  const draftTimes = useMemo(() => (draft ? { start: draft.block.start, end: draft.block.end } : null), [draft]);
  const { createId } = route;
  const newBlock = () => addOn(days.includes(today) ? today : (days[0] ?? today));

  return {
    items,
    grid: { selected, draft: draftTimes, onOpen, onDraft, onPlace, canLand, onLift: writes.pause, onDelete },
    create: { id: createId, onClick: newBlock },
    addOn,
    open: selected !== null || draft !== null,
    openDays,
    leave: leavePanel,
    panel: (
      <RoutinePanel
        ref={route.panel}
        block={shown}
        fieldsKey={shown ? (route.draftKeyOf(shown.id) ?? shown.key) : undefined}
        draft={route.panelDraft((held) => held.name.trim() !== "")}
        timeZone={timeZone}
        weekStart={weekStart}
        nameError={draft?.error ?? null}
        onName={(name) => route.editNew({ name })}
        onCommitName={route.commitNew}
        onValue={saveValue}
        onTimes={saveTimes}
        onDays={saveDays}
        onDelete={deleteOpen}
        onClose={close}
        afterClose={route.afterPanel}
      />
    ),
  };
}
