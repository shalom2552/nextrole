import { copy, type Dashboard, type DrawnLayout } from "@nextrole/shared";
import type { CardAim } from "../board/card-focus";
import { type Arrow, columnOf, type RowsOf } from "./target";

export type Place = (aim: CardAim, to: Dashboard | null) => void;

export type Say = (text: string) => void;

export type Tell = (text: () => string) => void;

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

function spotOf(layout: DrawnLayout, id: string, rowsOf: RowsOf) {
  const found = columnOf(layout, id, rowsOf);
  if (!found) return null;
  const { zone, column, ids } = found;
  const many = !layout.phone && zone.home === "main" && layout.main.columns > 1;
  return {
    zone: layout.phone ? null : words.zones[zone.home],
    column: many ? (zone.columns > 1 ? column : zone.column) + 1 : null,
    place: ids.indexOf(id) + 1,
    count: ids.length,
  };
}

export function whereText(layout: DrawnLayout, id: string, rowsOf: RowsOf): string {
  const spot = spotOf(layout, id, rowsOf);
  return spot ? words.moving.where(spot.place, spot.count, spot.zone, spot.column) : "";
}

export function edgeText(layout: DrawnLayout, id: string, key: Arrow, rowsOf: RowsOf): string {
  if (key === "left" || key === "right") return words.moving[key];
  const spot = spotOf(layout, id, rowsOf);
  return words.moving[key === "up" ? "top" : "bottom"](spot?.zone ?? null, spot?.column ?? null);
}
