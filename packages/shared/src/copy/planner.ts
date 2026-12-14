import { common } from "./common.js";
import { capitalized, count } from "./format.js";
import { terms } from "./terms.js";

const hours = { one: "hour", many: "hours" };

export const planner = {
  intro: `${capitalized(terms.block.sentence.many)} here show on the Calendar every week. Changes apply from today and leave days changed there as they are.`,
  hoursAWeek: (total: number) => `${count(Math.round(total * 10) / 10, hours)} a week`,
  routineBlock: terms.routineBlock.title.one,
  routineBlockOn: (weekday: string) => `${terms.routineBlock.title.one} on ${weekday}`,
  show: "Show",
  routine: terms.routine.title,
  weekdays: "Weekdays",
  onTheseDays: "On These Days",
  loadError: common.loadError(terms.routineBlock.title.many),
};
