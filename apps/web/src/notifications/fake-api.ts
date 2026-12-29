import {
  emptyProfile,
  externalBusyPath,
  externalCalendarsPath,
  type GoalWeek,
  goalActivities,
  goalWeekPath,
  type NotificationList,
  type RecentInteractions,
  type RemindersCut,
  remindersPath,
  settingDefaults,
  type StageCounts,
  type WaitingRows,
} from "@nextrole/shared";
import { stageCountsPath } from "../applications/stage-counts-api";
import { dashboardPath } from "../dashboard/api";
import { defaultRead } from "../dashboard/fake-api";
import { recentInteractionsPath, waitingPath } from "../interactions/api";
import { profilePath } from "../profile/api";

export const noNotifications: NotificationList = { notifications: [], total: 0, unread: 0, next: null };

const noRows = { rows: [], total: 0 };

export const noWaiting: WaitingRows = { states: { followUpDue: noRows, quiet: noRows }, next: null };

const noStageCounts: StageCounts = { counts: {}, next: null };

const noRecentInteractions: RecentInteractions = { interactions: [], next: null };

const noReminders: RemindersCut = { reminders: [], total: 0 };

const noGoalWeek: GoalWeek = { from: "", to: "", counts: Object.fromEntries(goalActivities.map(({ key }) => [key, 0])) as GoalWeek["counts"], hand: [] };

export const answerEmpty = async (url: string) => {
  if (url.startsWith("/api/notifications?")) return Response.json(noNotifications);
  if (url === waitingPath) return Response.json(noWaiting);
  if (url === stageCountsPath) return Response.json(noStageCounts);
  if (url === recentInteractionsPath) return Response.json(noRecentInteractions);
  if (url === profilePath) return Response.json(emptyProfile);
  if (url === "/api/settings") return Response.json(settingDefaults);
  if (url.startsWith(`${remindersPath}?`)) return Response.json(noReminders);
  if (url.startsWith(`${goalWeekPath}?`)) return Response.json(noGoalWeek);
  if (url === externalCalendarsPath || url.startsWith(`${externalBusyPath}?`)) return Response.json({ items: [] });
  return Response.json(url === dashboardPath ? defaultRead : []);
};
