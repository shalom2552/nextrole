import { common } from "./common.js";
import { quote } from "./format.js";
import { terms } from "./terms.js";

const taskCount = (count: number) => `${count} ${count === 1 ? terms.task.title.one : terms.task.title.many}`;
const overdueCount = (count: number) => `${count} overdue`;
const countJoin = ", ";

export const calendar = {
  ofType: (type: string, label: string) => `${type} ${label}`,
  blockGone: `This ${terms.block.sentence.one} doesn’t exist.`,
  previousWeek: "Previous Week",
  nextWeek: "Next Week",
  previousDay: "Previous Day",
  nextDay: "Next Day",
  view: "View",
  dayView: "Day",
  weekView: "Week",
  show: "Show",
  onCalendar: "On the Calendar",
  showHidden: (hidden: number) => `Show, ${hidden} hidden`,
  showAll: "Show All",
  showLess: "Show Less",
  more: (hidden: number) => `${hidden} more`,
  allDay: "all day",
  allDayOf: (day: string) => `${day}, all day`,
  dayAt: (day: string, time: string) => `${day}, ${time}`,
  todayName: (day: string) => `${common.when.today}, ${day}`,
  weekOf: (day: string) => `Week of ${day}`,
  itemName: (title: string, kind: string, when: string, repeats = false) => `${title}, ${kind}, ${when}${repeats ? ", repeats" : ""}`,
  done: (when: string) => `${when}, done`,
  taskCount,
  overdueCount,
  countJoin,
  openTasks: (open: number, overdue: number) => `${taskCount(open)}${overdue > 0 ? `${countJoin}${overdueCount(overdue)}` : ""}`,
  allDayItems: (count: number) => `${count} all-day ${count === 1 ? "item" : "items"}`,
  allDayDone: (done: number) => (done === 1 ? "1 all-day item, done" : `${done} all-day items, all done`),
  blockCount: (count: number) => (count === 0 ? `No ${terms.block.title.many}` : `${count} ${count === 1 ? terms.block.title.one : terms.block.title.many}`),
  addHint: `Click an empty slot and type a name to add a ${terms.block.sentence.one}. Drag a ${terms.block.sentence.one} to move it, or its bottom edge to resize it.`,
  doneTasks: (done: number) => (done === 1 ? `1 ${terms.task.title.one}, done` : `${done} ${terms.task.title.many}, all done`),
  timeRange: (from: string, to: string) => `${from} to ${to}`,
  movedTo: (title: string, day: string, range: string) => `${title} moved to ${day}, ${range}.`,
  endsAt: (title: string, time: string) => `${title} now ends at ${time}.`,
  putBack: (title: string) => `${title} put back.`,
  repeatingBlock: `Repeating ${terms.block.title.one}`,
  timeTo: "–",
  endsLater: (days: number) => (days === 1 ? "Ends the next day." : `Ends ${days} days later.`),
  loadError: common.loadError("This Week"),
  repeatScope: {
    moveTitle: (name: string) => `Move Which ${quote(name)} ${terms.block.title.many}?`,
    resizeTitle: (name: string) => `Resize Which ${quote(name)} ${terms.block.title.many}?`,
    deleteTitle: (name: string) => `Delete Which ${quote(name)} ${terms.block.title.many}?`,
    saveTitle: (name: string) => `Save Changes to Which ${quote(name)} ${terms.block.title.many}?`,
    day: `This ${terms.block.title.one}`,
    after: `This and Following ${terms.block.title.many}`,
    all: `All ${terms.block.title.many}`,
  },
};
