import { type Dashboard, type DrawnCard, type DrawnMain, drawnLayout } from "@nextrole/shared";
import { type CSSProperties, useMemo, useState } from "react";
import { useTilesAcross } from "../../components/Tiles";
import type { ShownWidget } from "../kinds";
import { useMasonry } from "./use-masonry";
import { WidgetCard } from "./WidgetCard";

type Shown = ReadonlyMap<string, ShownWidget>;

interface BoardProps {
  dashboard: Dashboard;
  shown: Shown;
}

export function Board({ dashboard, shown }: BoardProps) {
  const [board, fit] = useTilesAcross("--spacing-dashboard-track", "main");
  const layout = useMemo(() => drawnLayout(dashboard, fit), [dashboard, fit]);
  return (
    <div ref={board} data-slot="dashboard-board" className="flex min-w-0 items-start gap-card p-edge">
      {layout.phone ? (
        <div data-slot="dashboard-column" className="grid min-w-0 flex-1 grid-cols-1 gap-card">
          <Cards cards={layout.cards} shown={shown} />
        </div>
      ) : (
        <>
          {layout.left && <Side zone="left" cards={layout.left} shown={shown} />}
          {layout.main.heights === "stacks" ? <Stacks main={layout.main} shown={shown} /> : <Grid main={layout.main} shown={shown} />}
          {layout.right && <Side zone="right" cards={layout.right} shown={shown} />}
        </>
      )}
    </div>
  );
}

function Cards({ cards, shown }: { cards: readonly DrawnCard[]; shown: Shown }) {
  return cards.map((card) => {
    const widget = shown.get(card.widget.id);
    return widget && <WidgetCard key={card.widget.id} shown={widget} width={card.width} />;
  });
}

function Side({ zone, cards, shown }: { zone: "left" | "right"; cards: readonly DrawnCard[]; shown: Shown }) {
  return (
    <div data-slot="dashboard-zone" data-zone={zone} className="flex w-dashboard-track shrink-0 flex-col gap-card">
      <Cards cards={cards} shown={shown} />
    </div>
  );
}

function Grid({ main, shown }: { main: DrawnMain; shown: Shown }) {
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
      className="grid min-w-0 flex-1 grid-cols-(--board-columns) gap-card data-[heights=masonry]:auto-rows-(--spacing-masonry-unit) data-[heights=masonry]:gap-y-0 data-[heights=masonry]:*:row-span-(--card-rows) data-[heights=masonry]:*:self-start"
    >
      <Cards cards={main.cards} shown={shown} />
    </div>
  );
}

function Stacks({ main, shown }: { main: DrawnMain; shown: Shown }) {
  const stacks = Array.from({ length: main.columns }, (_, column) => ({ column, cards: main.cards.filter((card) => card.column === column) }));
  return (
    <div data-slot="dashboard-zone" data-zone="main" data-heights={main.heights} className="flex min-w-0 flex-1 gap-card">
      {stacks.map(({ column, cards }) => (
        <div key={column} data-slot="dashboard-stack" className="flex min-w-0 flex-1 basis-0 flex-col gap-card">
          <Cards cards={cards} shown={shown} />
        </div>
      ))}
    </div>
  );
}
