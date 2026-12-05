import { copy, type Dashboard, type DrawnLayout, type DropPlace, zonesOf } from "@nextrole/shared";
import type { CardAim } from "../board/card-focus";

export type Place = (aim: CardAim, to: Dashboard) => void;

export type Say = (text: string) => void;

export interface BoardDrawn {
  dashboard: Dashboard;
  fit: number;
  layout: DrawnLayout;
  titleOf: (id: string) => string;
}

export interface Latest {
  drawn: BoardDrawn;
  place: Place | undefined;
}

const words = copy.dashboard.edit;

export function whereText(layout: DrawnLayout, id: string, place: DropPlace): string {
  const zone = zonesOf(layout).find((one) => one.home === place.home && one.stack === place.column);
  const others = zone?.cards.filter((card) => card.widget.id !== id) ?? [];
  const at = place.before === null ? others.length : others.findIndex((card) => card.widget.id === place.before);
  if (layout.phone) return words.moving.where(at + 1, others.length + 1, null, null);
  const stacked = place.home === "main" && layout.main.heights === "stacks" && layout.main.columns > 1;
  return words.moving.where(at + 1, others.length + 1, words.zones[place.home], stacked ? place.column + 1 : null);
}
