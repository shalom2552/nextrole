import { copy } from "@nextrole/shared";
import {
  type Active,
  type Announcements,
  type CollisionDetection,
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardCode,
  type KeyboardCodes,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  type Over,
  pointerWithin,
  type UniqueIdentifier,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { defaultRangeExtractor, measureElement, type Range, useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { type CSSProperties, memo, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { useBelow } from "../hooks/use-below";
import { GroupName, groupName, type TableGroup } from "./DataTable";
import { IconButton } from "./IconButton";
import { Loaded } from "./LoadError";
import { kanbanColumnScrollerProps } from "./page-scroller";
import { useScrollEdges } from "./scroll-edges";

export interface KanbanAdd {
  label: string;
  tooltip: string;
  to: string;
  search: Record<string, unknown>;
}

export type KanbanColumn<Row> = Omit<TableGroup<Row>, "label"> & { label: string; droppable: boolean; add?: KanbanAdd };

export interface KanbanProps<Row> {
  columns: LoadingQuery<readonly KanbanColumn<Row>[]>;
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  rowName: (row: Row) => string;
  card: (row: Row) => ReactNode;
  onMove: (row: Row, to: string | null) => void;
  errorTitle: string;
  empty?: ReactNode;
  toolbar?: ReactNode;
}

type BoardProps<Row> = Omit<KanbanProps<Row>, "columns" | "errorTitle" | "empty" | "toolbar"> & { columns: readonly KanbanColumn<Row>[] };

interface Stop {
  id: UniqueIdentifier;
  accepts: boolean;
}

const columnId = (key: string | null): UniqueIdentifier => (key === null ? "none" : `column:${key}`);

const mouse = { activationConstraint: { distance: 5 } };

const keyboardCodes: KeyboardCodes = { start: [KeyboardCode.Space], end: [KeyboardCode.Space, KeyboardCode.Enter], cancel: [KeyboardCode.Esc] };

const collision: CollisionDetection = (args) => {
  const origin = args.active.data.current?.column;
  const droppableContainers = args.droppableContainers.filter((container) => container.data.current?.accepts || container.id === origin);
  return (args.pointerCoordinates ? pointerWithin : closestCenter)({ ...args, droppableContainers });
};

function announcements(starting: { current: boolean }): Announcements {
  const name = (active: Active) => String(active.data.current?.name ?? "");
  const from = (active: Active) => String(active.data.current?.columnLabel ?? "");
  const into = (over: Over) => String(over.data.current?.label ?? "");
  return {
    onDragStart: ({ active }) => {
      starting.current = true;
      return copy.lists.kanban.pickedUp(name(active), from(active));
    },
    onDragOver: ({ active, over }) => {
      const first = starting.current;
      starting.current = false;
      if (!over || (first && over.id === active.data.current?.column)) return undefined;
      return copy.lists.kanban.over(name(active), into(over));
    },
    onDragEnd: ({ active, over }) => (over ? copy.lists.kanban.dropped(name(active), into(over)) : copy.lists.kanban.cancelled(name(active), from(active))),
    onDragCancel: ({ active }) => copy.lists.kanban.cancelled(name(active), from(active)),
  };
}

const cardFrame = "flex flex-col gap-kanban-card-gap rounded-frame border bg-card px-kanban-card-x py-kanban-card-y text-left shadow-kanban-card transition-colors";

const columnFrame = "flex w-kanban-column shrink-0 flex-col rounded-card border bg-panel-tint";

const boardFrame = "flex gap-kanban-gap px-edge pt-kanban-top pb-kanban-bottom";

export function Kanban<Row>({ columns, errorTitle, empty, toolbar, ...board }: KanbanProps<Row>) {
  return (
    <div className="flex flex-col md:min-h-0 md:flex-1">
      {toolbar && <div className="border-b px-edge">{toolbar}</div>}
      <Loaded query={columns} title={errorTitle} loading={<BoardLoading />}>
        {(data) => (empty && data.every((column) => column.rows.length === 0) ? empty : <Board columns={data} {...board} />)}
      </Loaded>
    </div>
  );
}

const loadingColumns = ["first", "second", "third"];

function BoardLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className={cn(boardFrame, "overflow-hidden")}>
      {loadingColumns.map((key) => (
        <div key={key} aria-hidden className={columnFrame}>
          <div className="flex h-kanban-head items-center px-kanban-head-x">
            <Skeleton className="h-loading-line w-loading-short" />
          </div>
          <div className="flex flex-col gap-kanban-cards px-kanban-list-x pb-kanban-list-bottom">
            <Skeleton className="h-loading-list w-full rounded-frame" />
            <Skeleton className="h-loading-list w-full rounded-frame" />
          </div>
        </div>
      ))}
    </div>
  );
}

function useFitHeight(board: RefObject<HTMLElement | null>, on: boolean): CSSProperties | undefined {
  const [top, setTop] = useState<number>();
  const place = useCallback(() => {
    const box = board.current;
    if (!box) return;
    const at = Math.round(box.getBoundingClientRect().top + window.scrollY);
    setTop((before) => (before === at ? before : at));
  }, [board]);
  useLayoutEffect(() => {
    if (on) place();
  });
  useEffect(() => {
    if (!on) return;
    const observer = new ResizeObserver(place);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [on, place]);
  return on && top !== undefined ? { height: `max(var(--spacing-kanban-min), calc(100dvh - ${top}px - var(--spacing-tab-bar-clear)))` } : undefined;
}

interface Dragged<Row> {
  id: UniqueIdentifier;
  row: Row;
}

function Board<Row>({ columns, rowId, rowLink, rowName, card, onMove }: BoardProps<Row>) {
  const board = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(board);
  const fit = useFitHeight(board, useBelow("md"));
  const [dragged, setDragged] = useState<Dragged<Row> | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const focusedRef = useRef<string | null>(null);
  const keep = useCallback((id: string) => {
    focusedRef.current = id;
    setFocused(id);
  }, []);
  const learned = useRef<number | undefined>(undefined);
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
    const rect = ahead.filter((stop) => stop.accepts || stop.id === origin).flatMap((stop) => rects.get(stop.id) ?? [])[0];
    return rect && { x: rect.left + rect.width / 2 - width / 2, y: currentCoordinates.y };
  }, []);
  const keyboard = useMemo(() => ({ coordinateGetter, keyboardCodes }), [coordinateGetter]);
  const sensors = useSensors(useSensor(MouseSensor, mouse), useSensor(KeyboardSensor, keyboard));
  const starting = useRef(false);
  const accessibility = useMemo(() => ({ announcements: announcements(starting), screenReaderInstructions: { draggable: copy.lists.kanban.instructions } }), []);
  const started = ({ active }: DragStartEvent) => {
    const row = active.data.current?.row as Row | undefined;
    if (row !== undefined) setDragged({ id: active.id, row });
  };
  const ended = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const from = active.data.current;
    const into = over?.data.current;
    if (!from || !over || !into?.accepts || over.id === from.column) return;
    onMove(from.row as Row, into.key as string | null);
  };
  const kept = [focused, dragged === null ? null : String(dragged.id)];

  return (
    <DndContext sensors={sensors} collisionDetection={collision} accessibility={accessibility} onDragStart={started} onDragEnd={ended} onDragCancel={() => setDragged(null)}>
      <div
        ref={board}
        data-slot="kanban"
        data-more={more || undefined}
        onScroll={measure}
        style={fit}
        className={cn(boardFrame, "scroll-fade overflow-x-auto overflow-y-hidden [overflow-anchor:none] max-md:snap-x max-md:snap-mandatory max-md:scroll-px-edge md:min-h-0 md:flex-1")}
      >
        {columns.map((column) => (
          <Column
            key={column.key ?? ""}
            column={column}
            rowId={rowId}
            rowLink={rowLink}
            rowName={rowName}
            card={card}
            kept={kept}
            keep={keep}
            focusedRef={focusedRef}
            learned={learned}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{dragged && <div className={cn(cardFrame, "border-rule-strong")}>{card(dragged.row)}</div>}</DragOverlay>
    </DndContext>
  );
}

const overscan = 6;

const firstGuess = 80;

interface ColumnProps<Row> extends Pick<BoardProps<Row>, "rowId" | "rowLink" | "rowName" | "card"> {
  column: KanbanColumn<Row>;
  kept: readonly (string | null)[];
  keep: (id: string) => void;
  focusedRef: RefObject<string | null>;
  learned: RefObject<number | undefined>;
}

function Column<Row>({ column, rowId, rowLink, rowName, card, kept, keep, focusedRef, learned }: ColumnProps<Row>) {
  const { rows } = column;
  const id = columnId(column.key);
  const { setNodeRef, isOver, active } = useDroppable({ id, data: { key: column.key, label: column.label, accepts: column.droppable } });
  const nameId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const indexOf = useMemo(() => new Map(rows.map((row, index) => [rowId(row), index])), [rows, rowId]);
  const extra = kept.flatMap((key) => {
    const index = key === null ? undefined : indexOf.get(key);
    return index === undefined ? [] : [index];
  });
  const extraKey = extra.join(" ");
  const rangeExtractor = useCallback(
    (range: Range) => {
      const near = defaultRangeExtractor(range);
      const more = extraKey === "" ? [] : extraKey.split(" ").map(Number);
      return [...new Set([...near, ...more])].sort((a, b) => a - b);
    },
    [extraKey],
  );
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => learned.current ?? firstGuess,
    getItemKey: (index) => {
      const row = rows[index];
      return row === undefined ? index : rowId(row);
    },
    overscan,
    rangeExtractor,
    measureElement: (element: Element, entry: ResizeObserverEntry | undefined, instance: Virtualizer<HTMLDivElement, Element>) => {
      const size = measureElement(element, entry, instance);
      if (size > 0 && learned.current === undefined) learned.current = size;
      return size;
    },
    initialRect: { width: 0, height: typeof window === "undefined" ? 0 : window.innerHeight },
  });
  const target = isOver && active?.data.current?.column !== id;

  return (
    <div ref={setNodeRef} data-slot="kanban-column" data-over={target || undefined} className={cn(columnFrame, "snap-start transition-colors data-over:bg-primary-tint")}>
      <div className="flex h-kanban-head shrink-0 items-center gap-group-gap px-kanban-head-x">
        <h2 aria-labelledby={groupName(nameId)} className="flex min-w-0 flex-1 items-center gap-group-gap">
          <GroupName id={nameId} label={column.label} count={rows.length} color={column.color} />
        </h2>
        {column.add && <IconButton label={column.add.label} tooltip={column.add.tooltip} icon={PlusIcon} to={column.add.to} search={column.add.search} data-edge="end" />}
      </div>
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
                aria-setsize={rows.length}
                className={cn("absolute inset-x-0 top-0", item.index > 0 && "pt-kanban-cards")}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <KanbanCard
                  row={row}
                  id={rowId(row)}
                  column={id}
                  columnLabel={column.label}
                  rowLink={rowLink}
                  rowName={rowName}
                  card={card}
                  keep={keep}
                  focusedRef={focusedRef}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

interface CardProps<Row> extends Pick<BoardProps<Row>, "rowLink" | "rowName" | "card"> {
  row: Row;
  id: string;
  column: UniqueIdentifier;
  columnLabel: string;
  keep: (id: string) => void;
  focusedRef: RefObject<string | null>;
}

const KanbanCard = memo(function KanbanCard<Row>({ row, id, column, columnLabel, rowLink, rowName, card, keep, focusedRef }: CardProps<Row>) {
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
      aria-describedby={attributes["aria-describedby"]}
      onFocus={() => keep(id)}
      className={cn(cardFrame, "hover:border-rule-strong", isDragging && "opacity-idle")}
      {...listeners}
    >
      {card(row)}
    </Link>
  );
}) as <Row>(props: CardProps<Row>) => ReactNode;
