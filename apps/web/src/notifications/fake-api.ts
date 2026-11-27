import type { NotificationList, WaitingList } from "@nextrole/shared";
import { dashboardPath } from "../dashboard/api";
import { defaultRead } from "../dashboard/fake-api";
import { waitingPath } from "../interactions/api";

export const noNotifications: NotificationList = { notifications: [], total: 0, unread: 0, next: null };

export const noWaiting: WaitingList = { subjects: [], messages: {}, next: null };

export const answerEmpty = async (url: string) => {
  if (url.startsWith("/api/notifications?")) return Response.json(noNotifications);
  if (url === waitingPath) return Response.json(noWaiting);
  return Response.json(url === dashboardPath ? defaultRead : []);
};
