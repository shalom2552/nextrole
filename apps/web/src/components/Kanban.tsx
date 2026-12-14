import { copy } from "@nextrole/shared";
import {
  type Active,
  type CollisionDetection,
  closestCenter,
  DndContext,
  type DragCancelEvent,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardCode,
  type KeyboardCodes,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  type KeyboardSensorProps,
  type Over,
  pointerWithin,
  type UniqueIdentifier,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { useBelow } from "../hooks/use-below";
import { motionIsReduced } from "../settings/motion";
import { countOf, type TableGroup } from "./DataTable";
import { GroupName, groupName } from "./GroupBand";
import { IconButton, softDisabled } from "./IconButton";
import { cardFrame } from "./card-frame";
import { useListWindow } from "./list-window";
import { Loaded } from "./LoadError";
import { SkeletonLines } from "./SkeletonLines";
import { useFitHeight } from "./fit-height";
import { kanbanColumnScrollerProps, kanbanColumnSelector } from "./page-scroller";
import { useScrollEdges, useSidewaysWheel } from "./scroll-edges";
import { usePressSensors } from "./press-sensors";
import { type DragWords, useDragAnnouncements } from "./SortableRows";
import { type Sliding, useFlip } from "./use-flip";

interface KanbanAdd {
  label: string;
  tooltip: string;
  to: string;
  search: Record<string, unknown>;
}

export type KanbanHidden = "picked" | "empty";

export type KanbanColumn<Row> = Omit<TableGroup<Row>, "label"> & {
  label: string;
  droppable: boolean;
  add?: KanbanAdd;
  hidden?: KanbanHidden;
  menu?: ReactNode;
  editor?: ReactNode;
  movable?: boolean;
};

export interface KanbanProps<Row> {
  columns: LoadingQuery<readonly KanbanColumn<Row>[]>;
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  rowName: (row: Row) => string;
  card: (row: Row) => ReactNode;
  lead?: ((row: Row) => ReactNode) | undefined;
  onMove: (row: Row, to: string | null) => void;
  onMoveColumn?: (key: string | null, over: string | null) => void;
  errorTitle: string;
  empty?: ReactNode;
  allHidden?: ReactNode;
  cardShape?: string;
  cut?: KanbanCut;
}

export interface KanbanCut {
  more: (n: number) => string;
  open: { to: string; search?: Record<string, unknown> | undefined };
  turns: { previous: string; next: string };
  footer: (turns: ReactNode) => ReactNode;
}

type BoardProps<Row> = Omit<KanbanProps<Row>, "columns" | "errorTitle" | "empty" | "allHidden"> & { columns: readonly KanbanColumn<Row>[] };

interface Stop {
  id: UniqueIdentifier;
  accepts: boolean;
}

const columnId = (key: string | null): UniqueIdentifier => (key === null ? "none" : `column:${key}`);

const keyboardCodes: KeyboardCodes = { start: [KeyboardCode.Space], end: [KeyboardCode.Space, KeyboardCode.Enter], cancel: [KeyboardCode.Esc] };

const isHead = (active: Active) => active.data.current?.kind === "column";

const collision: CollisionDetection = (args) => {
  const origin = args.active.data.current?.column;
  const head = isHead(args.active);
  const droppableContainers = args.droppableContainers.filter((container) => (head ? container.data.current?.movable : container.data.current?.accepts) || container.id === origin);
  return (args.pointerCoordinates ? pointerWithin : closestCenter)({ ...args, droppableContainers });
};

const cardName = (active: Active) => String(active.data.current?.name ?? "");
const fromLabel = (active: Active) => String(active.data.current?.columnLabel ?? "");
const intoLabel = (over: Over) => String(over.data.current?.label ?? "");
const ownColumn = (active: Active): UniqueIdentifier | undefined => active.data.current?.column;

const cardWords: DragWords = {
  onDragStart: ({ active }) => copy.lists.kanban.pickedUp(cardName(active), fromLabel(active)),
  onDragOver: (active, over) => copy.lists.kanban.over(cardName(active), intoLabel(over)),
  onDragEnd: ({ active, over }) => (over ? copy.lists.kanban.dropped(cardName(active), intoLabel(over)) : copy.lists.kanban.cancelled(cardName(active), fromLabel(active))),
  onDragCancel: ({ active }) => copy.lists.kanban.cancelled(cardName(active), fromLabel(active)),
};

function columnWords(stops: RefObject<readonly Stop[]>): DragWords {
  const sortable = copy.common.components.sortable;
  const place = (id: UniqueIdentifier | undefined) => sortable.position(stops.current.findIndex((stop) => stop.id === id) + 1, stops.current.length);
  const name = (active: Active) => fromLabel(active);
  return {
    onDragStart: ({ active }) => (isHead(active) ? sortable.pickedUp(name(active), place(ownColumn(active))) : cardWords.onDragStart({ active })),
    onDragOver: (active, over) => (isHead(active) ? sortable.moved(name(active), place(over.id)) : cardWords.onDragOver(active, over)),
    onDragEnd: (event) =>
      isHead(event.active)
        ? event.over
          ? sortable.droppedAt(name(event.active), place(event.over.id))
          : sortable.cancelled(name(event.active), place(ownColumn(event.active)))
        : cardWords.onDragEnd(event),
    onDragCancel: (event) => (isHead(event.active) ? sortable.cancelled(name(event.active), place(ownColumn(event.active))) : cardWords.onDragCancel(event)),
  };
}

class ColumnKeyboardSensor extends KeyboardSensor {
  constructor(props: KeyboardSensorProps) {
    const { context } = props;
    super({
      ...props,
      context: {
        get current() {
          return { ...context.current, scrollableAncestors: [] };
        },
      },
    });
  }
}

const cards: Sliding = { selector: "[data-card-id]", keyOf: (element) => element.dataset.cardId ?? "", wait: 1000 };

const columnFrame = "flex w-kanban-column shrink-0 flex-col rounded-card border bg-panel-tint";

const boardFrame = "flex gap-kanban-gap px-edge pt-kanban-top pb-kanban-bottom";

const kanbanMin = "var(--spacing-kanban-min)";

export function Kanban<Row>({ columns, errorTitle, empty, allHidden, ...board }: KanbanProps<Row>) {
  return (
    <div className="flex flex-col md:min-h-0 md:flex-1">
      <Loaded query={columns} title={errorTitle} loading={<BoardLoading />}>
        {(data) => (empty && data.every((column) => column.rows.length === 0) ? empty : allHidden && data.every((column) => column.hidden) ? allHidden : <Board columns={data} {...board} />)}
      </Loaded>
    </div>
  );
}

const loadingColumns = ["first", "second", "third"];

const loadingCards = 3;

interface BoardLoadingProps {
  cards?: number;
  fitted?: boolean;
}

export function BoardLoading({ cards = loadingCards, fitted = true }: BoardLoadingProps) {
  const board = useRef<HTMLDivElement>(null);
  const fit = useFitHeight(board, useBelow("md") && fitted, kanbanMin);
  return (
    <div ref={board} role="status" aria-label={copy.common.loadingLabel} data-slot="kanban-loading" style={fit} className={cn(boardFrame, "overflow-hidden md:min-h-0 md:flex-1")}>
      {loadingColumns.map((column) => (
        <div key={column} aria-hidden className={columnFrame}>
          <div className="flex h-kanban-head shrink-0 items-center px-kanban-head-x">
            <Skeleton className="h-loading-line w-loading-short" />
          </div>
          <div className="flex flex-col gap-kanban-cards px-kanban-list-x pb-kanban-list-bottom">
            {Array.from({ length: cards }, (_, at) => at).map((card) => (
              <div key={card} className={cardFrame}>
                <SkeletonLines className="gap-kanban-card-gap" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

interface Dragged<Row> {
  id: UniqueIdentifier;
  row: Row;
}

interface Anchor {
  column: UniqueIdentifier;
  left: number;
}

const columnNode = (board: HTMLElement | null, id: UniqueIdentifier) => board?.querySelector<HTMLElement>(`[data-column-id="${CSS.escape(String(id))}"]`);

function useStillColumn(board: RefObject<HTMLElement | null>, spacer: RefObject<HTMLElement | null>, revealed: boolean) {
  const anchor = useRef<Anchor | null>(null);
  const hold = useCallback(
    (column: UniqueIdentifier | undefined) => {
      const left = column === undefined ? undefined : columnNode(board.current, column)?.getBoundingClientRect().left;
      anchor.current = column === undefined || left === undefined ? null : { column, left };
    },
    [board],
  );
  useLayoutEffect(() => {
    const held = anchor.current;
    anchor.current = null;
    const box = board.current;
    const end = spacer.current;
    if (end && !revealed) end.style.width = "";
    if (!held || !box || !end) return;
    const node = columnNode(box, held.column);
    if (!node) return;
    const target = box.scrollLeft + node.getBoundingClientRect().left - held.left;
    for (let pass = 0; revealed && pass < 2; pass++) {
      const short = target - (box.scrollWidth - box.clientWidth);
      if (short <= 0) break;
      end.style.width = `${(Number.parseFloat(end.style.width) || 0) + short}px`;
    }
    box.scrollLeft = target;
  }, [revealed, board, spacer]);
  return hold;
}

function useOpeningColumn(board: RefObject<HTMLElement | null>, key: string | null | undefined, centered: boolean) {
  const center = useRef(centered);
  center.current = centered;
  useLayoutEffect(() => {
    const box = board.current;
    const node = key === undefined ? null : columnNode(box, columnId(key));
    if (!box || !node) return;
    const shown = box.getBoundingClientRect();
    const at = node.getBoundingClientRect();
    const inset = center.current ? (box.clientWidth - at.width) / 2 : Number.parseFloat(getComputedStyle(box).scrollPaddingLeft) || 0;
    box.scrollLeft += at.left - shown.left - box.clientLeft - inset;
  }, [board, key]);
}

const turnAfter = 800;

function edgeSide(box: HTMLElement, x: number): -1 | 0 | 1 {
  const left = box.getBoundingClientRect().left + box.clientLeft;
  const right = left + box.clientWidth;
  const inView = [...box.querySelectorAll("[data-slot=kanban-column]")].map((column) => column.getBoundingClientRect()).filter((rect) => rect.left >= left - 0.5 && rect.right <= right + 0.5);
  if (inView.length === 0) return 0;
  if (x > Math.max(...inView.map((rect) => rect.right))) return 1;
  if (x < Math.min(...inView.map((rect) => rect.left))) return -1;
  return 0;
}

function useEdgeTurns(board: RefObject<HTMLElement | null>) {
  const held = useRef({ side: 0, x: 0, timer: 0 });
  const stop = useCallback(() => {
    window.clearTimeout(held.current.timer);
    held.current.side = 0;
  }, []);
  const turn = useCallback(() => {
    const box = board.current;
    const now = held.current;
    if (!box || edgeSide(box, now.x) !== now.side) return stop();
    turnBoard(box, now.side);
    now.timer = window.setTimeout(turn, turnAfter);
  }, [board, stop]);
  const move = useCallback(
    ({ activatorEvent, delta }: DragMoveEvent) => {
      const box = board.current;
      const start = getEventCoordinates(activatorEvent);
      if (!box || !start) return;
      const now = held.current;
      now.x = start.x + delta.x;
      const side = edgeSide(box, now.x);
      if (side === now.side) return;
      stop();
      now.side = side;
      if (side !== 0) now.timer = window.setTimeout(turn, turnAfter);
    },
    [board, stop, turn],
  );
  useEffect(() => stop, [stop]);
  return { move, stop };
}

interface HeadDragged {
  label: string;
  count: number;
  color: string | undefined;
}

function Board<Row>({ columns: all, rowId, rowLink, rowName, card, lead, onMove, onMoveColumn, cardShape = "", cut }: BoardProps<Row>) {
  const board = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(board);
  useSidewaysWheel(board, undefined, kanbanColumnSelector, !cut);
  const phone = useBelow("md");
  const fit = useFitHeight(board, phone && !cut, kanbanMin);
  const oneColumn = useUnderTwoColumns(board, cut !== undefined);
  const snaps = phone || oneColumn;
  const centered = useRef(snaps);
  centered.current = snaps;
  const [dragged, setDragged] = useState<Dragged<Row> | null>(null);
  const [headDragged, setHeadDragged] = useState<HeadDragged | null>(null);
  const hasEmpty = all.some((column) => column.hidden === "empty");
  const revealed = dragged !== null && hasEmpty;
  const columns = useMemo(() => all.filter((column) => !column.hidden || (revealed && column.hidden === "empty")), [all, revealed]);
  const hold = useStillColumn(board, spacer, revealed);
  useOpeningColumn(board, columns.find((column) => column.opensAt)?.key, snaps);
  const slide = useFlip(cards);
  const [focused, setFocused] = useState<string | null>(null);
  const focusedRef = useRef<string | null>(null);
  const keep = useCallback((id: string) => {
    focusedRef.current = id;
    setFocused(id);
  }, []);
  const [learned, setLearned] = useState(() => ({ shape: cardShape, sizes: new Map<string, number>() }));
  if (learned.shape !== cardShape) setLearned({ shape: cardShape, sizes: new Map() });
  const { sizes } = learned;
  const stops = useRef<readonly Stop[]>([]);
  useLayoutEffect(() => {
    stops.current = columns.map((column) => ({ id: columnId(column.key), accepts: column.droppable }));
  });
  const coordinateGetter = useCallback<KeyboardCoordinateGetter>((event, { context, currentCoordinates }) => {
    const step = event.code === KeyboardCode.Right ? 1 : event.code === KeyboardCode.Left ? -1 : 0;
    const width = context.collisionRect?.width;
    if (step === 0 || width === undefined) return undefined;
    const origin = context.active?.data.current?.column;
    const order = stops.current;
    const at = order.findIndex((stop) => stop.id === (context.over?.id ?? origin));
    const rects = context.droppableRects;
    const ahead = step > 0 ? order.slice(at + 1) : order.slice(0, Math.max(at, 0)).reverse();
    const next = ahead.find((stop) => (stop.accepts || stop.id === origin) && rects.has(stop.id));
    if (!next) return undefined;
    context.droppableContainers.get(next.id)?.node.current?.scrollIntoView({ block: "nearest", inline: centered.current ? "center" : "nearest" });
    const rect = rects.get(next.id);
    return rect && { x: rect.left + rect.width / 2 - width / 2, y: currentCoordinates.y };
  }, []);
  const keyboard = useMemo(() => ({ coordinateGetter, keyboardCodes }), [coordinateGetter]);
  const sensors = useSensors(...usePressSensors(), useSensor(ColumnKeyboardSensor, keyboard));
  const words = useMemo(() => columnWords(stops), []);
  const announcements = useDragAnnouncements(words, ownColumn);
  const accessibility = useMemo(() => ({ announcements, screenReaderInstructions: { draggable: copy.lists.kanban.instructions } }), [announcements]);
  const turns = useEdgeTurns(board);
  const autoScroll = useMemo(() => ({ canScroll: (element: Element) => element !== board.current }), []);
  const started = ({ active }: DragStartEvent) => {
    if (isHead(active)) {
      const from = active.data.current;
      return setHeadDragged({ label: String(from?.columnLabel ?? ""), count: Number(from?.count ?? 0), color: from?.color });
    }
    const row = active.data.current?.row as Row | undefined;
    if (row === undefined) return;
    if (hasEmpty) hold(ownColumn(active));
    setDragged({ id: active.id, row });
  };
  const settle = (column: UniqueIdentifier | undefined) => {
    if (revealed) hold(column);
    setDragged(null);
  };
  const ended = ({ active, over }: DragEndEvent) => {
    turns.stop();
    const from = active.data.current;
    const into = over?.data.current;
    if (isHead(active)) {
      setHeadDragged(null);
      if (from && over && into?.movable && over.id !== from.column) onMoveColumn?.(from.key as string | null, into.key as string | null);
      return;
    }
    if (!from || !over || !into?.accepts || over.id === from.column) return settle(ownColumn(active));
    settle(over.id);
    const dropped = active.rect.current.translated;
    if (board.current) slide(board.current, dropped ? { id: String(active.id), box: dropped } : undefined);
    onMove(from.row as Row, into.key as string | null);
  };
  const cancelled = ({ active, activatorEvent }: DragCancelEvent) => {
    turns.stop();
    if (isHead(active)) return setHeadDragged(null);
    settle(ownColumn(active));
    const card = activatorEvent?.target;
    if (card instanceof Element) (card.closest("[data-slot=kanban-column]") ?? card).scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const kept = [focused, dragged === null ? null : String(dragged.id)];

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      accessibility={accessibility}
      autoScroll={autoScroll}
      onDragStart={started}
      onDragMove={turns.move}
      onDragEnd={ended}
      onDragCancel={cancelled}
    >
      <div
        ref={board}
        data-slot="kanban"
        data-more={more || undefined}
        onScroll={measure}
        style={fit}
        className={cn(
          boardFrame,
          "edge-fade scroll-px-edge overflow-x-auto overflow-y-hidden overscroll-x-contain [overflow-anchor:none] md:min-h-0 md:flex-1",
          snaps && dragged === null && "snap-x snap-mandatory",
        )}
      >
        {columns.map((column, index) => (
          <Column
            key={column.key ?? ""}
            column={column}
            index={index}
            canMove={onMoveColumn !== undefined}
            rowId={rowId}
            rowLink={rowLink}
            rowName={rowName}
            card={card}
            lead={lead}
            kept={kept}
            keep={keep}
            focusedRef={focusedRef}
            sizes={sizes}
            cut={cut}
          />
        ))}
        <div ref={spacer} aria-hidden className="-ml-kanban-gap shrink-0" />
      </div>
      {cut?.footer(more === "" ? null : <ColumnTurns board={board} more={more} words={cut.turns} />)}
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <CardLead lead={lead && <div inert>{lead(dragged.row)}</div>}>
            <div className={cn(cardFrame, "border-rule-strong", lead && "ps-kanban-card-lead")}>{card(dragged.row)}</div>
          </CardLead>
        )}
        {headDragged && (
          <div className="flex h-kanban-head w-kanban-column items-center gap-group-gap rounded-card border border-rule-strong bg-panel-tint px-kanban-head-x shadow-kanban-card">
            <GroupName id={headOverlayId} label={headDragged.label} count={headDragged.count} color={headDragged.color} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

const headOverlayId = "kanban-head-overlay";

const columnStep = (box: HTMLElement) => {
  const column = box.querySelector<HTMLElement>("[data-slot=kanban-column]");
  return column ? column.offsetWidth + (Number.parseFloat(getComputedStyle(box).columnGap) || 0) : box.clientWidth;
};

const turnBoard = (box: HTMLElement, step: number) => box.scrollBy({ left: step * columnStep(box), behavior: motionIsReduced() ? "instant" : "smooth" });

function useUnderTwoColumns(board: RefObject<HTMLElement | null>, on: boolean): boolean {
  const [under, setUnder] = useState(false);
  useLayoutEffect(() => {
    const box = board.current;
    if (!on || !box) return;
    const update = () => setUnder(box.clientWidth < 2 * columnStep(box));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [board, on]);
  return on && under;
}

interface ColumnTurnsProps {
  board: RefObject<HTMLElement | null>;
  more: string;
  words: KanbanCut["turns"];
}

function ColumnTurns({ board, more, words }: ColumnTurnsProps) {
  const edges = more.split(" ");
  const turn = (step: number, open: boolean) => {
    const box = board.current;
    if (open && box) turnBoard(box, step);
  };
  const back = edges.includes("start");
  const ahead = edges.includes("end");
  return (
    <div data-slot="column-turns" className="flex shrink-0 items-center gap-chips pointer-coarse:gap-icon-sm-apart">
      <IconButton label={words.previous} icon={ChevronLeftIcon} aria-disabled={!back || undefined} className={softDisabled} onClick={() => turn(-1, back)} />
      <IconButton label={words.next} icon={ChevronRightIcon} aria-disabled={!ahead || undefined} className={softDisabled} data-edge="end" onClick={() => turn(1, ahead)} />
    </div>
  );
}

const overscan = 6;

const firstGuess = () => 80;

const cardSize = (index: number) => (index === 0 ? "first" : "card");

interface ColumnProps<Row> extends Pick<BoardProps<Row>, "rowId" | "rowLink" | "rowName" | "card" | "lead" | "cut"> {
  column: KanbanColumn<Row>;
  index: number;
  canMove: boolean;
  kept: readonly (string | null)[];
  keep: (id: string) => void;
  focusedRef: RefObject<string | null>;
  sizes: Map<string, number>;
}

function Column<Row>({ column, index, canMove, rowId, rowLink, rowName, card, lead, kept, keep, focusedRef, sizes, cut }: ColumnProps<Row>) {
  const { rows } = column;
  const count = countOf(column);
  const id = columnId(column.key);
  const movable = canMove && column.movable === true;
  const { setNodeRef, isOver, active } = useDroppable({ id, data: { key: column.key, label: column.label, accepts: column.droppable, movable } });
  const head = useDraggable({
    id: `head:${String(id)}`,
    disabled: !movable || column.editor !== undefined,
    data: { kind: "column", key: column.key, column: id, columnLabel: column.label, count, color: column.color, index },
  });
  const nameId = useId();
  const cardOf = (row: Row) => (
    <CardLead lead={lead?.(row)}>
      <KanbanCard row={row} id={rowId(row)} column={id} columnLabel={column.label} rowLink={rowLink} rowName={rowName} card={card} led={lead !== undefined} keep={keep} focusedRef={focusedRef} />
    </CardLead>
  );
  const cards = { rows, rowId, nameId, count, cardOf };
  const Head = cut ? "h3" : "h2";
  const headOver = active !== null && isHead(active);
  const target = isOver && !headOver && active?.data.current?.column !== id;
  const from = active?.data.current?.index;
  const insert = isOver && headOver && movable && active?.data.current?.column !== id && typeof from === "number" ? (from < index ? "after" : "before") : undefined;

  return (
    <div
      ref={setNodeRef}
      data-slot="kanban-column"
      data-column-id={id}
      data-over={target || undefined}
      data-insert={insert}
      className={cn(columnFrame, "relative snap-center transition-colors data-over:bg-primary-tint", head.isDragging && "opacity-idle")}
    >
      <div className="flex min-h-kanban-head shrink-0 items-center gap-group-gap px-kanban-head-x">
        {column.editor ?? (
          <Head
            ref={head.setNodeRef}
            data-slot="kanban-head"
            aria-labelledby={groupName(nameId)}
            onMouseDown={(event) => head.listeners?.onMouseDown?.(event)}
            onTouchStart={(event) => head.listeners?.onTouchStart?.(event)}
            className={cn("flex min-w-0 flex-1 items-center gap-group-gap", movable && "cursor-grab")}
          >
            <GroupName id={nameId} label={column.label} count={count} color={column.color} />
          </Head>
        )}
        {(column.add || column.menu) && (
          <div className="flex h-kanban-head shrink-0 items-center gap-group-gap self-start pointer-coarse:gap-icon-sm-apart">
            {column.add && (
              <IconButton label={column.add.label} tooltip={column.add.tooltip} icon={PlusIcon} to={column.add.to} search={column.add.search} data-edge={column.menu ? undefined : "end"} />
            )}
            {column.menu}
          </div>
        )}
      </div>
      {cut ? <AllCards {...cards} more={cut.more} open={cut.open} /> : <WindowedCards {...cards} kept={kept} sizes={sizes} />}
    </div>
  );
}

interface CardsProps<Row> {
  rows: readonly Row[];
  rowId: (row: Row) => string;
  nameId: string;
  count: number;
  cardOf: (row: Row) => ReactNode;
}

function WindowedCards<Row>({ rows, rowId, nameId, count, cardOf, kept, sizes }: CardsProps<Row> & Pick<ColumnProps<Row>, "kept" | "sizes">) {
  const scroller = useRef<HTMLDivElement>(null);
  const keys = useMemo(() => rows.map(rowId), [rows, rowId]);
  const options = useListWindow<HTMLDivElement>({ keys, kept, overscan, sizes, sizeKey: cardSize, firstGuess });
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => scroller.current });
  const measured = useRef(sizes);
  useLayoutEffect(() => {
    if (measured.current === sizes) return;
    measured.current = sizes;
    virtualizer.measure();
    for (const item of scroller.current?.querySelectorAll("li[data-index]") ?? []) virtualizer.measureElement(item);
  }, [sizes, virtualizer]);
  return (
    <div ref={scroller} {...kanbanColumnScrollerProps} className="min-h-0 flex-1 overflow-y-auto px-kanban-list-x pb-kanban-list-bottom [overflow-anchor:none]">
      <ul aria-labelledby={groupName(nameId)} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index];
          if (row === undefined) return null;
          return (
            <li
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              aria-posinset={item.index + 1}
              aria-setsize={count}
              className={cn("absolute inset-x-0 top-0", item.index > 0 && "pt-kanban-cards")}
              style={{ transform: `translateY(${item.start}px)` }}
            >
              {cardOf(row)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AllCards<Row>({ rows, rowId, nameId, count, cardOf, more, open }: CardsProps<Row> & Pick<KanbanCut, "more" | "open">) {
  return (
    <div className="flex flex-1 flex-col gap-kanban-cards px-kanban-list-x pb-kanban-list-bottom">
      <ul aria-labelledby={groupName(nameId)} className="flex flex-col gap-kanban-cards">
        {rows.map((row, index) => (
          <li key={rowId(row)} data-index={index} aria-posinset={index + 1} aria-setsize={count}>
            {cardOf(row)}
          </li>
        ))}
      </ul>
      {count > rows.length && (
        <Link
          to={open.to}
          search={open.search}
          data-slot="column-more"
          className="flex min-h-picker-item items-center self-start rounded-item px-kanban-card-x text-caption text-faint transition-colors pointer-coarse:min-h-button-hit hover:text-foreground"
        >
          {more(count - rows.length)}
        </Link>
      )}
    </div>
  );
}

function CardLead({ lead, children }: { lead: ReactNode; children: ReactNode }) {
  if (!lead) return children;
  return (
    <div className="relative">
      <span data-slot="kanban-card-lead" className="pointer-events-none absolute inset-0 z-10 border border-transparent px-kanban-card-x py-kanban-card-y">
        <span className="pointer-events-auto flex h-(--text-row-title--line-height) w-row-lead items-center justify-center">{lead}</span>
      </span>
      {children}
    </div>
  );
}

interface CardProps<Row> extends Pick<BoardProps<Row>, "rowLink" | "rowName" | "card"> {
  row: Row;
  led: boolean;
  id: string;
  column: UniqueIdentifier;
  columnLabel: string;
  keep: (id: string) => void;
  focusedRef: RefObject<string | null>;
}

const KanbanCard = memo(function KanbanCard<Row>({ row, id, column, columnLabel, rowLink, rowName, card, led, keep, focusedRef }: CardProps<Row>) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id, data: { row, name: rowName(row), column, columnLabel } });
  const own = useRef<HTMLAnchorElement | null>(null);
  const ref = useCallback(
    (node: HTMLAnchorElement | null) => {
      own.current = node;
      setNodeRef(node);
    },
    [setNodeRef],
  );
  useLayoutEffect(() => {
    const now = document.activeElement;
    if (focusedRef.current === id && (now === null || now === document.body)) own.current?.focus();
  }, [focusedRef, id]);
  return (
    <Link
      ref={ref}
      to={rowLink(row)}
      data-slot="kanban-card"
      data-card-id={id}
      aria-describedby={attributes["aria-describedby"]}
      onFocus={() => keep(id)}
      className={cn(cardFrame, "hover:border-rule-strong [-webkit-touch-callout:none]", led && "ps-kanban-card-lead", isDragging && "opacity-idle")}
      {...listeners}
    >
      {card(row)}
    </Link>
  );
}) as <Row>(props: CardProps<Row>) => ReactNode;
