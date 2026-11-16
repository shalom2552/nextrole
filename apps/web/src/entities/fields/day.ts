// A stored day is a calendar day, not an instant, so it is built in the local zone and reads as itself in every zone.
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date).toLocaleDateString(undefined, { dateStyle: "medium" });
}
