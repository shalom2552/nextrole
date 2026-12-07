import { common } from "./common.js";
import { terms } from "./terms.js";

export const calendar = {
  ofType: (type: string, label: string) => `${type} ${label}`,
  blockGone: `This ${terms.block.sentence.one} doesn’t exist.`,
  previousWeek: "Previous Week",
  nextWeek: "Next Week",
  show: "Show",
  onCalendar: "On the Calendar",
  showHidden: (hidden: number) => `Show, ${hidden} hidden`,
  showAll: "Show All",
  showLess: "Show Less",
  more: (hidden: number) => `${hidden} more`,
  moreShort: (hidden: number) => `+${hidden}`,
  allDay: "all day",
  allDayOf: (day: string) => `${day}, all day`,
  dayAt: (day: string, time: string) => `${day}, ${time}`,
  todayName: (day: string) => `${common.when.today}, ${day}`,
  weekOf: (day: string) => `Week of ${day}`,
  itemName: (title: string, kind: string, when: string) => `${title}, ${kind}, ${when}`,
  timeRange: (from: string, to: string) => `${from} to ${to}`,
  movedTo: (title: string, day: string, range: string) => `${title} moved to ${day}, ${range}.`,
  endsAt: (title: string, time: string) => `${title} now ends at ${time}.`,
  putBack: (title: string) => `${title} put back.`,
  endsLater: (days: number) => (days === 1 ? "Ends the next day." : `Ends ${days} days later.`),
  loadError: common.loadError("This Week"),
};
