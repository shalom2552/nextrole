import type { NotificationList, StageCounts, WaitingList } from "@nextrole/shared";
import { stageCountsPath } from "../applications/stage-counts-api";
import { dashboardPath } from "../dashboard/api";
import { defaultRead } from "../dashboard/fake-api";
import { waitingPath } from "../interactions/api";

export const noNotifications: NotificationList = { notifications: [], total: 0, unread: 0, next: null };

export const noWaiting: WaitingList = { subjects: [], messages: {}, next: null };

export const noStageCounts: StageCounts = { counts: {}, next: null };

export const answerEmpty = async (url: string) => {
  if (url.startsWith("/api/notifications?")) return Response.json(noNotifications);
  if (url === waitingPath) return Response.json(noWaiting);
  if (url === stageCountsPath) return Response.json(noStageCounts);
  return Response.json(url === dashboardPath ? defaultRead : []);
};
