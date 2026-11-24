import type { NotificationList } from "@nextrole/shared";

export const noNotifications: NotificationList = { notifications: [], total: 0, unread: 0, next: null };

export const answerEmpty = async (url: string) => Response.json(url.startsWith("/api/notifications?") ? noNotifications : []);
