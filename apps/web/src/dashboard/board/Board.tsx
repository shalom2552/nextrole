import { copy, type Dashboard, type DrawnCard, type DrawnMain, drawnLayout, type Home } from "@nextrole/shared";
import { type CSSProperties, type ReactNode, type Ref, useId, useImperativeHandle, useMemo, useState } from "react";
import type { ShownWidget } from "../kinds";
import { cn } from "@/lib/utils";
import { type Carry, DragRoot, type Drop, useBoardDrag } from "../drag/use-board-drag";
import { useMasonry } from "./use-masonry";
import type { CardFocus } from "./card-focus";
import { type CardEdit, WidgetCard } from "./WidgetCard";

type Shown = ReadonlyMap<string, ShownWidget>;

interface BoardProps {
  dashboard: Dashboard;
  shown: Shown;
  fit: number;
  register: CardFocus["register"];
  edit?: CardEdit;
  carry?: Ref<Carry | null>;
}

interface Drawn {
  shown: Shown;
  register: CardFocus["register"];
  edit: CardEdit | undefined;
  drop: Drop | null;
  lifted: string | null;
  held: string | null;
}

interface Slot {
  before: string | null;
  width: number;
  height: number;
}

interface CardsProps extends Omit<Drawn, "drop"> {
  cards: readonly DrawnCard[];
  slot: Slot | null;
  sizable?: boolean;
}

const slotIn = (drop: Drop | null, home: Home, column: number, columns: number): Slot | null =>
  drop && drop.place.home === home && drop.place.column === column ? { before: drop.place.before, width: Math.min(drop.width, columns), height: drop.height } : null;

export function Board({ dashboard, shown, fit, register, edit, carry }: BoardProps) {
  const layout = useMemo(() => drawnLayout(dashboard, fit), [dashboard, fit]);
  const drag = useBoardDrag({ dashboard, fit, layout, titleOf: (id) => shown.get(id)?.title ?? "" }, edit?.place);
  const { drop } = drag;
  useImperativeHandle<Carry | null, Carry | null>(carry, () => (edit ? drag.carry : null), [edit, drag.carry]);
  const { lifted } = drag.keys;
  const held = drop?.held ?? null;
  const drawn = { shown, register, edit, drop, lifted, held };
  return (
    <DragRoot drag={drag} movable={edit !== undefined} data-slot="dashboard-board" className="flex min-w-0 gap-card">
        {layout.phone ? (
          <div data-slot="dashboard-column" data-zone="main" className="grid min-w-0 flex-1 grid-cols-1 content-start gap-card">
            <Cards cards={layout.cards} slot={slotIn(drop, "main", 0, 1)} shown={shown} register={register} edit={edit} lifted={lifted} held={held} />
          </div>
        ) : (
          <>
            {layout.left && <Side zone="left" cards={layout.left} {...drawn} />}
            <Zone zone="main" edit={edit} style={{ "--main-basis": `calc(${layout.main.columns} * var(--spacing-dashboard-track) + ${layout.main.columns - 1} * var(--spacing-card))` } as CSSProperties} className="min-w-0 grow basis-(--main-basis)">
              {layout.main.heights === "stacks" ? <Stacks main={layout.main} {...drawn} /> : <Grid main={layout.main} sizable={dashboard.columns > 1} {...drawn} />}
            </Zone>
            {layout.right && <Side zone="right" cards={layout.right} {...drawn} />}
          </>
        )}
    </DragRoot>
  );
}

function Cards({ cards, shown, register, edit, lifted, held, slot, sizable }: CardsProps) {
  const drawn = cards.map((card) => {
    const one = shown.get(card.widget.id);
    return one && <WidgetCard key={card.widget.id} widget={one.widget} kind={one.kind} title={one.title} width={card.width} register={register} edit={edit} sizable={sizable} lifted={lifted === card.widget.id} hidden={held === card.widget.id} />;
  });
  if (!slot) return drawn;
  const at = slot.before === null ? -1 : cards.findIndex((card) => card.widget.id === slot.before);
  return drawn.toSpliced(at < 0 ? drawn.length : at, 0, <DropSlot key="drop-slot" slot={slot} />);
}

function DropSlot({ slot }: { slot: Slot }) {
  return (
    <div
      data-slot="drop-slot"
      aria-hidden
      style={{ "--card-width": slot.width, "--slot-height": `${slot.height}px` } as CSSProperties}
      className="col-span-(--card-width) min-h-(--slot-height) rounded-card border border-dashed border-rule-strong"
    />
  );
}

function Side({ zone, cards, drop, ...drawn }: Drawn & { zone: "left" | "right"; cards: readonly DrawnCard[] }) {
  return (
    <Zone zone={zone} edit={drawn.edit} className="w-dashboard-track min-w-0">
      <div data-slot="dashboard-zone" data-zone={zone} className="flex grow flex-col gap-card">
        <Cards cards={cards} slot={slotIn(drop, zone, 0, 1)} {...drawn} />
      </div>
    </Zone>
  );
}

function Grid({ main, sizable, drop, ...drawn }: Drawn & { main: DrawnMain; sizable: boolean }) {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const masonry = main.heights === "masonry";
  const slot = slotIn(drop, "main", 0, main.columns);
  useMasonry(masonry ? grid : null, [...main.cards.map((card) => card.widget.id), slot ? "drop-slot" : ""].join());
  return (
    <div
      ref={setGrid}
      data-slot="dashboard-zone"
      data-zone="main"
      data-heights={main.heights}
      style={{ "--board-columns": `repeat(${main.columns},minmax(0,1fr))` } as CSSProperties}
      className="grid grow grid-cols-(--board-columns) content-start gap-card data-[heights=masonry]:auto-rows-(--spacing-masonry-unit) data-[heights=masonry]:gap-y-0 data-[heights=masonry]:*:row-span-(--card-rows) data-[heights=masonry]:*:self-start"
    >
      <Cards cards={main.cards} slot={slot} sizable={sizable} {...drawn} />
    </div>
  );
}

function Stacks({ main, drop, ...drawn }: Drawn & { main: DrawnMain }) {
  const stacks = Array.from({ length: main.columns }, (_, column) => ({ column, cards: main.cards.filter((card) => card.column === column) }));
  return (
    <div data-slot="dashboard-stacks" className="flex grow gap-card">
      {stacks.map(({ column, cards }) => (
        <div key={column} data-slot="dashboard-stack" data-zone="main" data-column={column} className="flex min-w-0 flex-1 basis-0 flex-col gap-card">
          <Cards cards={cards} slot={slotIn(drop, "main", column, 1)} {...drawn} />
        </div>
      ))}
    </div>
  );
}

function Zone({ zone, edit, style, className, children }: { zone: "left" | "main" | "right"; edit: CardEdit | undefined; style?: CSSProperties; className: string; children: ReactNode }) {
  const labelId = useId();
  return (
    <fieldset aria-labelledby={edit && labelId} style={style} className={cn("flex flex-col gap-label", className)}>
      {edit && (
        <span id={labelId} className="text-field-label text-muted-foreground">
          {copy.dashboard.edit.zones[zone]}
        </span>
      )}
      {children}
    </fieldset>
  );
}
