import { copy, type Dashboard, type DrawnCard, type DrawnMain, drawnLayout } from "@nextrole/shared";
import { type CSSProperties, type ReactNode, useId, useMemo, useState } from "react";
import type { ShownWidget } from "../kinds";
import { cn } from "@/lib/utils";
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
}

interface Drawn {
  shown: Shown;
  register: CardFocus["register"];
  edit: CardEdit | undefined;
}

interface CardsProps extends Drawn {
  cards: readonly DrawnCard[];
  sizable?: boolean;
}

export function Board({ dashboard, shown, fit, register, edit }: BoardProps) {
  const layout = useMemo(() => drawnLayout(dashboard, fit), [dashboard, fit]);
  const drawn = { shown, register, edit };
  return (
    <div data-slot="dashboard-board" className="flex min-w-0 items-start gap-card">
      {layout.phone ? (
        <div data-slot="dashboard-column" className="grid min-w-0 flex-1 grid-cols-1 gap-card">
          <Cards cards={layout.cards} {...drawn} />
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
    </div>
  );
}

function Cards({ cards, shown, register, edit, sizable }: CardsProps) {
  return cards.map((card) => {
    const one = shown.get(card.widget.id);
    return one && <WidgetCard key={card.widget.id} widget={one.widget} kind={one.kind} title={one.title} width={card.width} register={register} edit={edit} sizable={sizable} />;
  });
}

function Side({ zone, cards, ...drawn }: Omit<CardsProps, "sizable"> & { zone: "left" | "right" }) {
  return (
    <Zone zone={zone} edit={drawn.edit} className="w-dashboard-track min-w-0">
      <div data-slot="dashboard-zone" data-zone={zone} className="flex flex-col gap-card">
        <Cards cards={cards} {...drawn} />
      </div>
    </Zone>
  );
}

function Grid({ main, sizable, ...drawn }: Drawn & { main: DrawnMain; sizable: boolean }) {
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
      <Cards cards={main.cards} sizable={sizable} {...drawn} />
    </div>
  );
}

function Stacks({ main, ...drawn }: Drawn & { main: DrawnMain }) {
  const stacks = Array.from({ length: main.columns }, (_, column) => ({ column, cards: main.cards.filter((card) => card.column === column) }));
  return (
    <div data-slot="dashboard-zone" data-zone="main" data-heights={main.heights} className="flex gap-card">
      {stacks.map(({ column, cards }) => (
        <div key={column} data-slot="dashboard-stack" className="flex min-w-0 flex-1 basis-0 flex-col gap-card">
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
