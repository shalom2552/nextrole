import { app } from "./app.js";
import { calendar } from "./calendar.js";
import { changes } from "./changes.js";
import { common } from "./common.js";
import { dashboard } from "./dashboard.js";
import { fields } from "./fields.js";
import { goals } from "./goals.js";
import { lists } from "./lists.js";
import { optionLists } from "./option-lists.js";
import { planner } from "./planner.js";
import { records } from "./records.js";
import { server } from "./server.js";
import { starter } from "./starter.js";
import { terms } from "./terms.js";

export const copy = { terms, common, app, lists, records, fields, optionLists, server, changes, starter, dashboard, calendar, planner, goals } as const;

export {
  article,
  capitalized,
  count,
  formatClock,
  formatClockRange,
  formatDay,
  formatDayDate,
  formatDayRange,
  formatDays,
  formatLongDay,
  formatHour,
  formatShortClock,
  formatShortClockRange,
  formatLocal,
  formatTime,
  formatWeekdayOf,
  list,
  ordinal,
  plural,
  quote,
} from "./format.js";
export type { Forms, Noun, Term } from "./terms.js";
