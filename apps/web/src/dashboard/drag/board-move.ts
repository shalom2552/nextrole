import { copy, type Dashboard, type DrawnLayout, zonesOf } from "@nextrole/shared";
import type { CardAim } from "../board/card-focus";
import type { Arrow } from "./target";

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

function spotOf(layout: DrawnLayout, id: string) {
  for (const zone of zonesOf(layout)) {
    const card = zone.cards.find((one) => one.widget.id === id);
    if (!card) continue;
    const column = zone.flow ? zone.cards.filter((one) => one.column === card.column) : zone.cards;
    const many = !layout.phone && zone.home === "main" && layout.main.columns > 1;
    return {
      zone: layout.phone ? null : words.zones[zone.home],
      column: many ? (zone.flow ? card.column : zone.column) + 1 : null,
      place: column.indexOf(card) + 1,
      count: column.length,
    };
  }
  return null;
}

export function whereText(layout: DrawnLayout, id: string): string {
  const spot = spotOf(layout, id);
  return spot ? words.moving.where(spot.place, spot.count, spot.zone, spot.column) : "";
}

export function edgeText(layout: DrawnLayout, id: string, key: Arrow): string {
  if (key === "left" || key === "right") return words.moving[key];
  const spot = spotOf(layout, id);
  return words.moving[key === "up" ? "top" : "bottom"](spot?.zone ?? null, spot?.column ?? null);
}
