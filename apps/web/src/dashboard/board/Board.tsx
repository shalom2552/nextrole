import { copy, type Dashboard, type DrawnCard, type DrawnMain, drawnLayout } from "@nextrole/shared";
import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
import type { ShownWidget } from "../kinds";
import { cn } from "@/lib/utils";
import { useMasonry } from "./use-masonry";
import { type CardEdit, WidgetCard } from "./WidgetCard";

type Shown = ReadonlyMap<string, ShownWidget>;

interface BoardProps {
  dashboard: Dashboard;
  shown: Shown;
  fit: number;
  edit?: CardEdit;
}

interface CardsProps {
  cards: readonly DrawnCard[];
  shown: Shown;
  edit: CardEdit | undefined;
  sizable?: boolean;
}

export function Board({ dashboard, shown, fit, edit }: BoardProps) {
  const layout = useMemo(() => drawnLayout(dashboard, fit), [dashboard, fit]);
  return (
    <div data-slot="dashboard-board" className="flex min-w-0 items-start gap-card">
      {layout.phone ? (
        <div data-slot="dashboard-column" className="grid min-w-0 flex-1 grid-cols-1 gap-card">
          <Cards cards={layout.cards} shown={shown} edit={edit} />
        </div>
      ) : (
        <>
          {layout.left && <Side zone="left" cards={layout.left} shown={shown} edit={edit} />}
          <Zone zone="main" edit={edit} className="min-w-0 flex-1">
            {layout.main.heights === "stacks" ? <Stacks main={layout.main} shown={shown} edit={edit} /> : <Grid main={layout.main} shown={shown} edit={edit} />}
          </Zone>
          {layout.right && <Side zone="right" cards={layout.right} shown={shown} edit={edit} />}
        </>
      )}
    </div>
  );
}

function Cards({ cards, shown, edit, sizable }: CardsProps) {
  return cards.map((card) => {
    const widget = shown.get(card.widget.id);
    return widget && <WidgetCard key={card.widget.id} shown={widget} width={card.width} edit={edit} sizable={sizable} />;
  });
}

function Side({ zone, cards, shown, edit }: Omit<CardsProps, "sizable"> & { zone: "left" | "right" }) {
  return (
    <Zone zone={zone} edit={edit} className="w-dashboard-track shrink-0">
      <div data-slot="dashboard-zone" data-zone={zone} className="flex flex-col gap-card">
        <Cards cards={cards} shown={shown} edit={edit} />
      </div>
    </Zone>
  );
}

function Grid({ main, shown, edit }: { main: DrawnMain; shown: Shown; edit: CardEdit | undefined }) {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const masonry = main.heights === "masonry";
  useMasonry(masonry ? grid : null, main.cards.map((card) => card.widget.id).join());
  return (
    <div
      ref={setGrid}
      data-slot="dashboard-zone"
      data-zone="main"
      data-heights={main.heights}
      style={{ "--board-columns": `repeat(${main.columns},minmax(0,1fr))` } as CSSProperties}
      className="grid grid-cols-(--board-columns) gap-card data-[heights=masonry]:auto-rows-(--spacing-masonry-unit) data-[heights=masonry]:gap-y-0 data-[heights=masonry]:*:row-span-(--card-rows) data-[heights=masonry]:*:self-start"
    >
      <Cards cards={main.cards} shown={shown} edit={edit} sizable={main.columns > 1} />
    </div>
  );
}

function Stacks({ main, shown, edit }: { main: DrawnMain; shown: Shown; edit: CardEdit | undefined }) {
  const stacks = Array.from({ length: main.columns }, (_, column) => ({ column, cards: main.cards.filter((card) => card.column === column) }));
  return (
    <div data-slot="dashboard-zone" data-zone="main" data-heights={main.heights} className="flex gap-card">
      {stacks.map(({ column, cards }) => (
        <div key={column} data-slot="dashboard-stack" className="flex min-w-0 flex-1 basis-0 flex-col gap-card">
          <Cards cards={cards} shown={shown} edit={edit} />
        </div>
      ))}
    </div>
  );
}

function Zone({ zone, edit, className, children }: { zone: "left" | "main" | "right"; edit: CardEdit | undefined; className: string; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-label", className)}>
      {edit && <span className="text-field-label text-muted-foreground">{copy.dashboard.edit.zones[zone]}</span>}
      {children}
    </div>
  );
}
