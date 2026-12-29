import { copy } from "./copy/index.js";
import { minutesInDay } from "./zone.js";

export const leadMax = 365 * minutesInDay;

export const leadUnits = { minutes: 1, hours: 60, days: minutesInDay } as const;

export type LeadUnit = keyof typeof leadUnits;

const longestFirst: readonly LeadUnit[] = ["days", "hours", "minutes"];

export const leadUnitOf = (lead: number): LeadUnit => longestFirst.find((unit) => lead % leadUnits[unit] === 0) ?? "minutes";

export function leadLabel(lead: number): string {
  if (lead === 0) return copy.common.lead.atStart;
  const unit = leadUnitOf(lead);
  return copy.common.lead.before(lead / leadUnits[unit], unit);
}
