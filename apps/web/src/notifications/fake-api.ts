import type { NotificationList } from "@nextrole/shared";
import { dashboardPath, noDashboard } from "../dashboard/fake-api";

export const noNotifications: NotificationList = { notifications: [], total: 0, unread: 0, next: null };

export const answerEmpty = async (url: string) => {
  if (url.startsWith("/api/notifications?")) return Response.json(noNotifications);
  return Response.json(url === dashboardPath ? noDashboard : []);
};
