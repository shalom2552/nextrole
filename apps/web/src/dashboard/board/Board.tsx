import { copy, type Dashboard, type DrawnCard, type DrawnMain, drawnLayout } from "@nextrole/shared";
import { type CSSProperties, type ReactNode, type Ref, useId, useImperativeHandle, useMemo, useState } from "react";
import type { ShownWidget } from "../kinds";
import { cn } from "@/lib/utils";
import { type Carry, DragRoot, type Drop, useBoardDrag } from "../drag/use-board-drag";
import { useMasonry } from "./use-masonry";
import type { CardFocus } from "./card-focus";
import { type CardActs, type CardEdit, slotLook, WidgetCard } from "./WidgetCard";

type Shown = ReadonlyMap<string, ShownWidget>;

interface BoardProps {
  dashboard: Dashboard;
  shown: Shown;
  fit: number;
  register: CardFocus["register"];
  acts: CardActs;
  edit?: CardEdit | undefined;
  carry?: Ref<Carry | null>;
}

interface Drawn {
  shown: Shown;
  register: CardFocus["register"];
  acts: CardActs;
  edit: CardEdit | undefined;
  drop: Drop | null;
  lifted: string | null;
}

interface CardsProps extends Drawn {
  cards: readonly DrawnCard[];
  columns?: number;
}

export function Board({ dashboard, shown, fit, register, acts, edit, carry }: BoardProps) {
  const saved = useMemo(() => drawnLayout(dashboard, fit), [dashboard, fit]);
  const drag = useBoardDrag({ dashboard, fit, layout: saved, titleOf: (id) => shown.get(id)?.title ?? "" }, edit?.place);
  const { drop } = drag;
  const layout = drop?.layout ?? saved;
  useImperativeHandle<Carry | null, Carry | null>(carry, () => (edit ? drag.carry : null), [edit, drag.carry]);
  const { lifted } = drag.keys;
  const drawn = { shown, register, acts, edit, drop, lifted };
  return (
    <DragRoot drag={drag} movable={edit !== undefined} data-slot="dashboard-board" className="flex min-w-0 gap-card">
      {layout.phone ? (
        <div data-slot="dashboard-column" data-zone="main" className="grid min-w-0 flex-1 grid-cols-1 content-start gap-card">
          <Cards cards={layout.cards} {...drawn} />
        </div>
      ) : (
        <>
          {layout.left && <Side zone="left" cards={layout.left} {...drawn} />}
          <Zone
            zone="main"
            edit={edit}
            style={{ "--main-basis": `calc(${layout.main.columns} * var(--spacing-dashboard-track) + ${layout.main.columns - 1} * var(--spacing-card))` } as CSSProperties}
            className="min-w-0 grow basis-(--main-basis)"
          >
            {layout.main.heights === "stacks" ? <Stacks main={layout.main} {...drawn} /> : <Grid main={layout.main} {...drawn} />}
          </Zone>
          {layout.right && <Side zone="right" cards={layout.right} {...drawn} />}
        </>
      )}
    </DragRoot>
  );
}

function Cards({ cards, shown, register, acts, edit, lifted, drop, columns }: CardsProps) {
  return cards.map((card) => {
    const one = shown.get(card.widget.id);
    const held = drop?.held === card.widget.id;
    if (!one) return held ? <DropSlot key="drop-slot" width={card.width} height={drop.height} /> : null;
    return (
      <WidgetCard
        key={card.widget.id}
        widget={one.widget}
        kind={one.kind}
        title={one.title}
        width={card.width}
        register={register}
        acts={acts}
        edit={edit}
        columns={columns}
        lifted={lifted === card.widget.id}
        held={held}
      />
    );
  });
}

function DropSlot({ width, height }: { width: number; height: number }) {
  return (
    <div data-drop-slot aria-hidden style={{ "--card-width": width, "--slot-height": `${height}px` } as CSSProperties} className={cn("col-span-(--card-width) min-h-(--slot-height)", slotLook)} />
  );
}

function Side({ zone, cards, ...drawn }: Drawn & { zone: "left" | "right"; cards: readonly DrawnCard[] }) {
  return (
    <Zone zone={zone} edit={drawn.edit} className="w-dashboard-track min-w-0">
      <div data-slot="dashboard-zone" data-zone={zone} className="flex grow flex-col gap-card">
        <Cards cards={cards} {...drawn} />
      </div>
    </Zone>
  );
}

function Grid({ main, ...drawn }: Drawn & { main: DrawnMain }) {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const masonry = main.heights === "masonry";
  useMasonry(masonry ? grid : null, `${main.columns}:${main.cards.map((card) => card.widget.id).join()}`);
  return (
    <div
      ref={setGrid}
      data-slot="dashboard-zone"
      data-zone="main"
      data-heights={main.heights}
      style={{ "--board-columns": `repeat(${main.columns},minmax(0,1fr))` } as CSSProperties}
      className="grid grow grid-cols-(--board-columns) content-start gap-card data-[heights=masonry]:auto-rows-(--spacing-masonry-unit) data-[heights=masonry]:gap-y-0 data-[heights=masonry]:*:row-span-(--card-rows) data-[heights=masonry]:*:self-start"
    >
      <Cards cards={main.cards} columns={main.columns} {...drawn} />
    </div>
  );
}

function Stacks({ main, ...drawn }: Drawn & { main: DrawnMain }) {
  const stacks = Array.from({ length: main.columns }, (_, column) => ({ column, cards: main.cards.filter((card) => card.column === column) }));
  return (
    <div data-slot="dashboard-stacks" className="flex grow gap-card">
      {stacks.map(({ column, cards }) => (
        <div key={column} data-slot="dashboard-stack" data-zone="main" data-column={column} className="flex min-w-0 flex-1 basis-0 flex-col gap-card">
          <Cards cards={cards} {...drawn} />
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
