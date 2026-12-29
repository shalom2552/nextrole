import type { DatedItem } from "@nextrole/shared";

export const calendarPath = "/calendar";

export const blockInDay = (item: Pick<DatedItem, "id" | "series" | "occurrence">, day: string) => ({
  view: "day",
  day,
  block: item.series ?? item.id,
  ...(item.occurrence && { on: item.occurrence }),
});
