import { applyListState, copy, type EntityRecord, entityTitle, noteType } from "@nextrole/shared";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { CheckCheckIcon, type LucideIcon, PlusIcon, SearchXIcon, StickyNoteIcon } from "lucide-react";
import { type FocusEvent, type ReactNode, type RefObject, useDeferredValue, useId, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { loadFailure, settledQuery } from "../api/query-client";
import { EmptyState } from "../components/EmptyState";
import { useFocusHandoff } from "../components/focus-handoff";
import { cardFrame } from "../components/card-frame";
import { spacers, useFocusKeptWindow, useListTop } from "../components/list-window";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import type { RowWrite } from "../components/RowActions";
import { SegmentedControl, segmentedFill } from "../components/SegmentedControl";
import { useDeleteEntity } from "../entities/api";
import { newLabel, newPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { tokenWidth, useMainReaches } from "../hooks/use-main-reaches";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { SearchField } from "../lists/SearchField";
import { useListData } from "../lists/use-list-data";
import { useListState } from "../lists/use-list-state";
import { reminderIcon } from "../notifications/look";
import { GroupName } from "../components/DataTable";
import { type CardActions, NoteCard } from "./NoteCard";
import { groupReminders, type NoteSegment, notePreview, readSegment, type ReminderGroup, segmentNotes, segmentParam } from "./note-cards";
import { useMarkDone, useMarkNotDone } from "./use-mark-done";

const words = copy.records.notes;
const { labels } = noteType;

const noViews = settledQuery([]);

const emptyLooks: Record<NoteSegment, { icon: LucideIcon; title: string; description: string }> = {
  all: { icon: StickyNoteIcon, ...words.empty.all },
  reminders: { icon: reminderIcon, ...words.empty.reminders },
  done: { icon: CheckCheckIcon, ...words.empty.done },
};

export function NotesPage() {
  const { data: loaded, ...query } = useListData(noteType);
  const list = useListState(noteType, loaded, noViews);
  const search: Record<string, unknown> = useSearch({ strict: false });
  const segment = readSegment(search[segmentParam]);
  const navigate = useNavigate();
  const today = useToday();
  const now = useMinuteClock();
  const phone = useBelow("md");
  const state = useDeferredValue(list.state);
  const data = list.data;
  const searchBox = useRef<HTMLTextAreaElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    if (!data) return undefined;
    return segmentNotes(applyListState(data.records, state, data.fields, data.context, today).records, segment);
  }, [data, state, today, segment]);
  const actions = useCardActions(shown ?? noNotes, region);
  const newNote = { to: newPath(noteType), search: segment === "reminders" ? { reminder: today } : undefined };

  const choose = (next: NoteSegment) =>
    void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, [segmentParam]: next === "all" ? undefined : next }), replace: true });

  const clearSearch = () => {
    list.change({ search: "" });
    if (!phone) searchBox.current?.focus();
  };

  const failure = loadFailure({ ...query, data });
  const searched = state.search.trim() !== "";
  let body: ReactNode;
  if (failure) body = <LoadError title={copy.common.loadError(labels.title.many)} error={failure} onRetry={() => void query.refetch()} />;
  else if (!shown || !data) body = <CardsLoading />;
  else if (shown.length > 0) body = <NoteCards notes={shown} grouped={segment === "reminders"} today={today} now={now} actions={actions} />;
  else if (searched)
    body = (
      <EmptyState icon={SearchXIcon} title={copy.lists.empty.noMatches} description={copy.lists.empty.noMatchesBody(labels, "search")}>
        <Button variant="outline" onClick={clearSearch}>
          {copy.lists.empty.clear("search")}
        </Button>
      </EmptyState>
    );
  else {
    const look = emptyLooks[segment];
    body = (
      <EmptyState icon={look.icon} title={look.title} description={look.description}>
        {segment !== "done" && (
          <Button asChild>
            <Link to={newNote.to} search={newNote.search}>
              <PlusIcon />
              {newLabel(noteType)}
            </Link>
          </Button>
        )}
      </EmptyState>
    );
  }

  return (
    <Page title={labels.title.many} layout="collection" actions={[{ label: newLabel(noteType), icon: PlusIcon, primary: true, ...newNote }]}>
      <div ref={region} className="flex flex-col md:flex-1">
        <div className="flex flex-col gap-list-toolbar-rows px-edge py-list-toolbar-y md:flex-row md:items-center md:gap-buttons">
          <div className="min-w-0 md:w-list-search">
            <SearchField ref={searchBox} value={list.state.search} onChange={list.typeSearch} onSettle={list.settleSearch} />
          </div>
          <SegmentedControl<NoteSegment>
            label={words.show}
            options={[
              { value: "all", label: words.segments.all },
              { value: "reminders", label: words.segments.reminders },
              { value: "done", label: words.segments.done },
            ]}
            value={segment}
            onChange={choose}
            className={cn(phone && segmentedFill)}
          />
        </div>
        {body}
      </div>
    </Page>
  );
}

function CardsLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="grid grid-cols-1 gap-card px-edge pb-edge @note-columns/main:grid-cols-2 @note-three/main:grid-cols-3">
      {["a", "b", "c", "d"].map((card) => (
        <div key={card} aria-hidden className={cardFrame}>
          <Skeleton className="h-(--text-row-title--line-height) w-loading-value max-w-full" />
          <Skeleton className="h-note-preview w-full" />
          <Skeleton className="h-control-sm w-loading-short" />
        </div>
      ))}
    </div>
  );
}

const learnedSizes = new Map<string, number>();
const firstGuess = { heading: 40, short: 80, tall: 150 };

type CardRow =
  | { kind: "cards"; key: string; notes: readonly EntityRecord[]; first: number; size: "short" | "tall" }
  | { kind: "heading"; key: string; group: ReminderGroup; count: number };

function cardRows(notes: readonly EntityRecord[], columns: number, groups: ReturnType<typeof groupReminders> | null): CardRow[] {
  const rows: CardRow[] = [];
  let first = 0;
  const chunk = (some: readonly EntityRecord[]) => {
    for (let at = 0; at < some.length; at += columns) {
      const row = some.slice(at, at + columns);
      rows.push({ kind: "cards", key: row.map((record) => record.id).join(" "), notes: row, first, size: row.every((record) => notePreview(record) === "") ? "short" : "tall" });
      first += row.length;
    }
  };
  if (groups === null) chunk(notes);
  else
    for (const { group, notes: some } of groups) {
      rows.push({ kind: "heading", key: `group:${group}`, group, count: some.length });
      chunk(some);
    }
  return rows;
}

const rowSize = (row: CardRow | undefined) => (row?.kind === "heading" ? "heading" : (row?.size ?? "tall"));

interface CardsProps {
  notes: readonly EntityRecord[];
  grouped: boolean;
  today: string;
  now: Date;
  actions: CardActions;
}

function NoteCards({ notes, grouped, today, now, actions }: CardsProps) {
  const two = useMainReaches("--container-note-columns");
  const three = useMainReaches("--container-note-three");
  const columns = three ? 3 : two ? 2 : 1;
  const phone = useBelow("md");
  const rows = useMemo(() => cardRows(notes, columns, grouped ? groupReminders(notes, today) : null), [notes, columns, grouped, today]);
  const keys = useMemo(() => rows.map((row) => row.key), [rows]);
  const listRef = useRef<HTMLUListElement>(null);
  const shared = { rows, keys, columns, total: notes.length, today, now, actions, listRef };
  return phone ? <WindowRows {...shared} /> : <PanelRows {...shared} />;
}

interface RowsProps {
  rows: readonly CardRow[];
  columns: number;
  total: number;
  today: string;
  now: Date;
  actions: CardActions;
  keys: readonly string[];
  listRef: RefObject<HTMLUListElement | null>;
}

const useNotesWindow = <Scroller extends Element | Window>({ keys, rows, columns }: RowsProps) =>
  useFocusKeptWindow<Scroller>({
    keys,
    sizes: learnedSizes,
    sizeKey: (index) => `notes:${columns}:${rowSize(rows[index])}`,
    firstGuess: (index) => firstGuess[rowSize(rows[index])],
  });

const useCardGap = () => useMemo(() => tokenWidth("--spacing-card") || 0, []);

const pageScroller = () => document.querySelector("[data-page-scroller]");

function WindowRows(props: RowsProps) {
  const { options, onFocus } = useNotesWindow<Window>(props);
  const virtualizer = useWindowVirtualizer({ ...options, gap: useCardGap(), scrollMargin: useListTop(props.listRef, window, [props.rows]) });
  return <Rows {...props} virtualizer={virtualizer} onFocus={onFocus} />;
}

function PanelRows(props: RowsProps) {
  const { options, onFocus } = useNotesWindow<Element>(props);
  const virtualizer = useVirtualizer({ ...options, gap: useCardGap(), getScrollElement: pageScroller, scrollMargin: useListTop(props.listRef, pageScroller, [props.rows]) });
  return <Rows {...props} virtualizer={virtualizer} onFocus={onFocus} />;
}

interface DrawnRows<Scroller extends Element | Window> extends RowsProps {
  virtualizer: Virtualizer<Scroller, Element>;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}

const columnClasses = ["grid-cols-1", "grid-cols-2", "grid-cols-3"];

function Rows<Scroller extends Element | Window>({ rows, columns, total, today, now, actions, listRef, onFocus, virtualizer }: DrawnRows<Scroller>) {
  const { drawn, before, after } = spacers(virtualizer);
  const { gap } = virtualizer.options;
  const id = useId();
  const spacer = (height: number) => <li aria-hidden className="col-span-full" style={{ height: height - gap }} />;
  return (
    <ul
      ref={listRef}
      aria-label={labels.title.many}
      tabIndex={-1}
      onFocus={onFocus}
      className={cn("grid gap-card px-edge pb-edge outline-none [overflow-anchor:none]", columnClasses[columns - 1])}
    >
      {before > 0 && spacer(before)}
      {drawn.flatMap((item) => {
        const row = rows[item.index];
        if (!row) return [];
        if (row.kind === "heading") {
          return (
            <li key={row.key} ref={virtualizer.measureElement} data-index={item.index} data-slot="note-group" className="col-span-full flex items-end pt-group-gap">
              <h2 className="flex min-w-0 items-center gap-group-gap">
                <GroupName id={`${id}${row.group}`} label={words.groups[row.group]} count={row.count} color={undefined} />
              </h2>
            </li>
          );
        }
        return row.notes.map((record, at) => (
          <NoteCard
            key={record.id}
            record={record}
            index={item.index}
            measure={at === 0 ? virtualizer.measureElement : undefined}
            position={row.first + at + 1}
            of={total}
            today={today}
            now={now}
            actions={actions}
          />
        ));
      })}
      {after > 0 && spacer(after)}
    </ul>
  );
}

const noNotes: readonly EntityRecord[] = [];

const cardOf = (region: HTMLElement | null, id: string) => region?.querySelector(`[data-note-card="${CSS.escape(id)}"]`);

function useCardActions(notes: readonly EntityRecord[], region: RefObject<HTMLDivElement | null>): CardActions {
  const markDone = useMarkDone();
  const markNotDone = useMarkNotDone();
  const { mutateAsync: remove } = useDeleteEntity(noteType);
  const keys = useMemo(() => notes.map((record) => record.id), [notes]);
  const handoff = useFocusHandoff({
    keys,
    itemOf: (id) => cardOf(region.current, id),
    targetIn: (card, action) => card.querySelector<HTMLElement>(`[data-row-action="${action}"]`) ?? card.querySelector<HTMLElement>('[data-row-action="more"]'),
    fallback: () =>
      region.current?.lastElementChild?.querySelector<HTMLElement>("a[href], button") ?? region.current?.querySelector<HTMLElement>('[data-slot="segmented-choice"][data-state="checked"]'),
  });

  return useMemo(() => {
    const run = (record: EntityRecord, write: RowWrite, action: string, work: () => Promise<unknown>, failed: string) =>
      write.run(async () => {
        handoff.hand(record.id, action);
        try {
          await work();
        } catch (error) {
          handoff.cancel();
          throw error;
        }
      }, failed);
    return {
      done: (record, note, write) => run(record, write, "done", () => markDone(note), words.markDone.error),
      reopen: (record, write) => run(record, write, "more", () => markNotDone({ id: record.id, title: entityTitle(noteType, record) }), words.markNotDone.error),
      remove: (record, write) => run(record, write, "more", () => remove(record.id), copy.records.delete.error(entityTitle(noteType, record))),
    };
  }, [markDone, markNotDone, remove, handoff]);
}
