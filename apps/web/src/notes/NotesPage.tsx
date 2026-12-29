import { copy, type EntityRecord, entityTitle, type ListState, noteType, readNoteColor } from "@nextrole/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { type LucideIcon, StickyNoteIcon, UploadIcon } from "lucide-react";
import { type FocusEvent, type RefObject, useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { loadFailure, settledQuery } from "../api/query-client";
import { ListEmpty } from "../lists/ListEmpty";
import { useFocusHandoff } from "../components/focus-handoff";
import { cardFrame } from "../components/card-frame";
import { spacers, useFocusKeptWindow, useListTop } from "../components/list-window";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { RecordSectionEmpty } from "../components/RecordLayout";
import type { RowWrite } from "../components/RowActions";
import { SegmentedControl } from "../components/SegmentedControl";
import { placeBeside, SlidePanel } from "../components/TabPages";
import { useSlides } from "../components/tab-slide";
import { useArchiveEntity, useDeleteEntity } from "../entities/api";
import { newLabel, newPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { tokenWidth, useMainReaches } from "../hooks/use-main-reaches";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { ToolbarShell } from "../lists/ToolbarShell";
import { useListData } from "../lists/use-list-data";
import { useListState, useListUrl } from "../lists/use-list-state";
import { reminderIcon } from "../notifications/look";
import { GroupName } from "../components/GroupBand";
import { FoldButton } from "../components/FoldButton";
import { IconButton } from "../components/IconButton";
import { usePaletteHex } from "../option-lists/colors";
import { type CardActions, NoteCard } from "./NoteCard";
import { groupNotes, type ListedNotes, type NoteGroup, type NoteGroups, type NoteSegment, noteSegments, notePreview, readSegment, segmentParam, useShownNotes } from "./note-cards";
import { useMarkDone } from "../entities/use-mark-done";
import { useImportMarkdown } from "./use-import-markdown";
import { useMarkNotDone } from "./use-mark-done";
import { useNoteColoring } from "./note-color";
import { pinError, pinnableNote, usePin } from "./use-pin";

const words = copy.records.notes;
const { labels } = noteType;

const noViews = settledQuery([]);

const emptyLooks: Record<NoteSegment, { icon: LucideIcon; title: string; description: string }> = {
  all: { icon: StickyNoteIcon, ...words.empty.all },
  notes: { icon: StickyNoteIcon, ...words.empty.notes },
  reminders: { icon: reminderIcon, ...words.empty.reminders },
};

const segmentOptions = noteSegments.map((value) => ({ value, label: words.segments[value] }));

const newSearchOf = (segment: NoteSegment, today: string) => (segment === "reminders" ? { reminder: today } : undefined);

export function NotesPage() {
  const { data: loaded, ...query } = useListData(noteType);
  const list = useListState(useListUrl(noteType, noViews.data), loaded, noViews);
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
  const panel = useRef<HTMLDivElement>(null);
  const shown = useShownNotes(data, state, today, segment);
  const coloring = useNoteColoring();
  const markdownImport = useImportMarkdown(() => {
    if (segment === "reminders") choose("all");
  });
  const [foldOpen, setFoldOpen] = useState(false);
  const actions = useCardActions(shown ?? noNotes, region, coloring.choose);
  const newNote = { to: newPath(noteType), search: newSearchOf(segment, today) };
  const create = data?.records.length === 0 ? undefined : { label: newLabel(noteType), ...newNote };
  const importButton = create && <IconButton label={words.importMarkdown} icon={UploadIcon} variant="outline" size="icon" disabled={markdownImport.importing} onClick={markdownImport.open} />;

  const go = (index: number) => {
    const next = noteSegments[index];
    return next && navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, [segmentParam]: next === "all" ? undefined : next }), replace: true });
  };

  const clearSearch = () => {
    list.change({ search: "" });
    if (!phone) searchBox.current?.focus();
  };

  const failure = loadFailure({ ...query, data });
  const shared: BodyShared = {
    failure,
    retry: () => void query.refetch(),
    loaded: data !== undefined,
    searched: state.search.trim() !== "",
    clearSearch,
    today,
    now,
    actions,
    fold: { open: foldOpen, toggle: () => setFoldOpen((open) => !open) },
    onImport: markdownImport.open,
    importing: markdownImport.importing,
  };
  const slideItems = noteSegments.map((each) => ({ content: () => <BesideNotes segment={each} data={data} state={state} shared={shared} /> }));
  const slides = useSlides(panel, noteSegments.indexOf(segment), slideItems, go, phone, shown !== undefined && data !== undefined);

  const choose = (next: NoteSegment) => {
    if (!phone) return void go(noteSegments.indexOf(next));
    placeBeside(panel.current);
    slides.pick(noteSegments.indexOf(next));
  };

  const segments = <SegmentedControl<NoteSegment> label={words.show} options={segmentOptions} value={phone ? (noteSegments[slides.shown] ?? segment) : segment} onChange={choose} />;

  return (
    <Page title={labels.title.many} layout="collection">
      <div ref={region} className="flex flex-col md:flex-1">
        <div className="px-edge">
          <ToolbarShell
            phone={phone}
            search={{ value: list.state.search, searching: list, ref: searchBox }}
            create={create}
            after={importButton}
            above={phone ? <div data-fill-row="">{segments}</div> : undefined}
            tools={phone ? undefined : segments}
          />
        </div>
        <SlidePanel panel={panel} phone={phone} slides={slides} items={slideItems} beside="bottom-0 flex flex-col" className="flex flex-col md:flex-1">
          <NotesBody notes={shown} segment={segment} shared={shared} />
        </SlidePanel>
      </div>
      {coloring.picker}
      {markdownImport.input}
    </Page>
  );
}

interface BodyShared {
  failure: ReturnType<typeof loadFailure>;
  retry: () => void;
  loaded: boolean;
  searched: boolean;
  clearSearch: () => void;
  today: string;
  now: Date;
  actions: CardActions;
  fold: Fold;
  onImport: () => void;
  importing: boolean;
}

function NotesBody({ notes, segment, shared }: { notes: readonly EntityRecord[] | undefined; segment: NoteSegment; shared: BodyShared }) {
  const { failure, today } = shared;
  if (failure) return <LoadError title={copy.common.loadError(labels.title.many)} error={failure} onRetry={shared.retry} />;
  if (!notes || !shared.loaded) return <CardsLoading />;
  if (notes.length > 0) return <NoteCards notes={notes} segment={segment} today={today} now={shared.now} actions={shared.actions} fold={shared.fold} />;
  return (
    <ListEmpty
      type={noteType}
      hiding={shared.searched ? "search" : null}
      onClear={shared.clearSearch}
      newSearch={newSearchOf(segment, today)}
      none={emptyLooks[segment]}
      extra={
        <Button type="button" variant="outline" disabled={shared.importing} onClick={shared.onImport}>
          <UploadIcon data-icon="inline-start" />
          {words.importMarkdown}
        </Button>
      }
    />
  );
}

function BesideNotes({ segment, data, state, shared }: { segment: NoteSegment; data: ListedNotes | undefined; state: ListState; shared: BodyShared }) {
  return <NotesBody notes={useShownNotes(data, state, shared.today, segment)} segment={segment} shared={shared} />;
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
const firstGuess = { heading: 40, line: 40, short: 80, tall: 150 };

type CardRow =
  | { kind: "cards"; key: string; notes: readonly EntityRecord[]; first: number; size: "short" | "tall" }
  | { kind: "heading"; key: string; group: NoteGroup; count: number }
  | { kind: "line"; key: string; text: string };

const folded: NoteGroup = "done";

function cardRows(notes: readonly EntityRecord[], columns: number, groups: NoteGroups | null, foldOpen: boolean): CardRow[] {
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
  else {
    if (groups[0]?.group === folded) rows.push({ kind: "line", key: "none-open", text: words.empty.noneOpen });
    for (const { group, notes: some } of groups) {
      rows.push({ kind: "heading", key: `group:${group}`, group, count: some.length });
      if (group !== folded || foldOpen) chunk(some);
    }
  }
  return rows;
}

const rowSize = (row: CardRow | undefined) => (row?.kind === "cards" || row === undefined ? (row?.size ?? "tall") : row.kind);

interface Fold {
  open: boolean;
  toggle: () => void;
}

interface CardsProps {
  notes: readonly EntityRecord[];
  segment: NoteSegment;
  today: string;
  now: Date;
  actions: CardActions;
  fold: Fold;
}

function NoteCards({ notes, segment, today, now, actions, fold }: CardsProps) {
  const two = useMainReaches("--container-note-columns");
  const three = useMainReaches("--container-note-three");
  const columns = three ? 3 : two ? 2 : 1;
  const phone = useBelow("md");
  const tintOf = usePaletteHex();
  const groups = useMemo(() => groupNotes(notes, segment, today), [notes, segment, today]);
  const rows = useMemo(() => cardRows(notes, columns, groups, fold.open), [notes, columns, groups, fold.open]);
  const keys = useMemo(() => rows.map((row) => row.key), [rows]);
  const listRef = useRef<HTMLUListElement>(null);
  const total = rows.reduce((sum, row) => sum + (row.kind === "cards" ? row.notes.length : 0), 0);
  const shared = { rows, keys, columns, total, today, now, actions, tintOf, listRef, fold };
  return phone ? <WindowRows {...shared} /> : <PanelRows {...shared} />;
}

interface RowsProps {
  rows: readonly CardRow[];
  fold: Fold;
  columns: number;
  total: number;
  today: string;
  now: Date;
  actions: CardActions;
  tintOf: (color: string | null) => string | undefined;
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

function Rows<Scroller extends Element | Window>({ rows, fold, columns, total, today, now, actions, tintOf, listRef, onFocus, virtualizer }: DrawnRows<Scroller>) {
  const { drawn, before, after } = spacers(virtualizer);
  const { gap } = virtualizer.options;
  const id = useId();
  const spacer = (height: number) => <li aria-hidden className="col-span-full" style={{ height: height - gap }} />;
  return (
    <ul
      ref={listRef}
      id={`${id}cards`}
      aria-label={labels.title.many}
      tabIndex={-1}
      onFocus={onFocus}
      className={cn("grid gap-card px-edge pb-edge outline-none [overflow-anchor:none]", columnClasses[columns - 1])}
    >
      {before > 0 && spacer(before)}
      {drawn.flatMap((item) => {
        const row = rows[item.index];
        if (!row) return [];
        if (row.kind === "line") {
          return (
            <li key={row.key} ref={virtualizer.measureElement} data-index={item.index} className="col-span-full">
              <RecordSectionEmpty>{row.text}</RecordSectionEmpty>
            </li>
          );
        }
        if (row.kind === "heading") {
          return (
            <li key={row.key} ref={virtualizer.measureElement} data-index={item.index} className="col-span-full flex items-end pt-group-gap">
              <h2 className="flex min-w-0 items-center gap-group-gap">
                {row.group === folded ? (
                  <FoldButton open={fold.open} controls={`${id}cards`} onClick={fold.toggle} className="min-w-0">
                    <GroupName id={`${id}${row.group}`} label={words.groups[row.group]} count={row.count} color={undefined} />
                  </FoldButton>
                ) : (
                  <GroupName id={`${id}${row.group}`} label={words.groups[row.group]} count={row.count} color={undefined} />
                )}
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
            tint={tintOf(readNoteColor(record.values.color))}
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

function useCardActions(notes: readonly EntityRecord[], region: RefObject<HTMLDivElement | null>, chooseColor: CardActions["chooseColor"]): CardActions {
  const markDone = useMarkDone(noteType);
  const markNotDone = useMarkNotDone();
  const pin = usePin();
  const { mutateAsync: remove } = useDeleteEntity(noteType);
  const { mutateAsync: archive } = useArchiveEntity(noteType, true);
  const keys = useMemo(() => notes.map((record) => record.id), [notes]);
  const handoff = useFocusHandoff({
    keys,
    itemOf: (id) => cardOf(region.current, id),
    targetIn: (card, action) => card.querySelector<HTMLElement>(`[data-row-action="${action}"]`) ?? card.querySelector<HTMLElement>('[data-row-action="more"]'),
    fallback: () =>
      region.current?.lastElementChild?.querySelector<HTMLElement>("a[href], button") ?? region.current?.querySelector<HTMLElement>('[data-slot="segmented-choice"][data-state="checked"]'),
  });

  return useMemo(() => {
    const run = (record: EntityRecord, write: RowWrite, action: string, work: () => Promise<unknown>, failed?: string) =>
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
      pin: (record, write) => {
        const note = pinnableNote(record);
        run(record, write, "more", () => pin(note), pinError(note));
      },
      chooseColor,
      reopen: (record, write) => run(record, write, "more", () => markNotDone({ id: record.id }), words.markNotDone.error),
      archive: (record, write) => run(record, write, "more", () => archive({ id: record.id, name: entityTitle(noteType, record) })),
      remove: (record, write) => run(record, write, "more", () => remove(record.id), copy.records.delete.error(entityTitle(noteType, record))),
    };
  }, [markDone, markNotDone, pin, archive, remove, handoff, chooseColor]);
}
