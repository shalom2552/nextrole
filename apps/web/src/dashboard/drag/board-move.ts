import { copy, type Dashboard, type DrawnLayout, zonesOf } from "@nextrole/shared";
import type { CardAim } from "../board/card-focus";
import { type Arrow, type Box, drawnColumns } from "./target";

export type Place = (aim: CardAim, to: Dashboard) => void;

export type Say = (text: string) => void;

export type Tell = (text: () => string) => void;

type BoxOf = (id: string) => Box;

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

function spotOf(layout: DrawnLayout, id: string, boxOf: BoxOf) {
  for (const zone of zonesOf(layout)) {
    if (!zone.cards.some((one) => one.widget.id === id)) continue;
    const columns = drawnColumns(zone, boxOf);
    const at = columns.findIndex((one) => one.includes(id));
    const column = columns[at] ?? [];
    const many = !layout.phone && zone.home === "main" && layout.main.columns > 1;
    return {
      zone: layout.phone ? null : words.zones[zone.home],
      column: many ? (zone.columns > 1 ? at : zone.column) + 1 : null,
      place: column.indexOf(id) + 1,
      count: column.length,
    };
  }
  return null;
}

export function whereText(layout: DrawnLayout, id: string, boxOf: BoxOf): string {
  const spot = spotOf(layout, id, boxOf);
  return spot ? words.moving.where(spot.place, spot.count, spot.zone, spot.column) : "";
}

export function edgeText(layout: DrawnLayout, id: string, key: Arrow, boxOf: BoxOf): string {
  if (key === "left" || key === "right") return words.moving[key];
  const spot = spotOf(layout, id, boxOf);
  return words.moving[key === "up" ? "top" : "bottom"](spot?.zone ?? null, spot?.column ?? null);
}
