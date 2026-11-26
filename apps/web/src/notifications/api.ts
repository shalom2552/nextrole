import { copy, type NotificationList, type NotificationMarked, type NotificationRef } from "@nextrole/shared";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, browserTimeZone } from "../api/client";
import { notificationsKey } from "../api/keys";
import { useRefetchAt } from "../entities/use-refetch-when-due";
import { useUndoableMutation } from "../undo/undo";

const unreadKey = [...notificationsKey, "unread"];

const listPath = (unread: boolean) => `/api/notifications?timeZone=${encodeURIComponent(browserTimeZone())}${unread ? "&unread=true" : ""}`;

const readList = () => apiRequest<NotificationList>(listPath(false));

export function useNotifications() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: notificationsKey, queryFn: readList });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey: notificationsKey }));
  return query;
}

export function useBellNotifications() {
  return useQuery({ queryKey: notificationsKey, queryFn: readList, refetchOnMount: false });
}

export function useUnreadNotifications() {
  return useQuery({ queryKey: unreadKey, queryFn: () => apiRequest<NotificationList>(listPath(true)) });
}

type Flags = { read: boolean; dismissed?: never } | { dismissed: boolean; read?: never };

export type NotificationStateChange = Flags & ({ items: readonly NotificationRef[]; all?: never; undo?: boolean } | { all: true; items?: never; undo?: never });

const words = copy.app.notifications;

function failed({ read, dismissed, all, undo }: NotificationStateChange): string {
  if (undo) return copy.app.undo.error;
  if (all) return dismissed ? words.dismissAllError : words.markAllReadError;
  if (dismissed !== undefined) return words.dismissError;
  return read ? words.markReadError : words.markUnreadError;
}

function leaveUnread(queryClient: QueryClient, list: NotificationList, { items, all, read, dismissed }: NotificationStateChange) {
  if (!read && !dismissed) return;
  const left = new Set(items?.map((item) => item.key));
  queryClient.setQueryData<NotificationList>(unreadKey, (unread) => unread && { ...list, notifications: all ? [] : unread.notifications.filter((notification) => !left.has(notification.key)) });
}

export function useNotificationState() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: async ({ items, all, undo: _undo, ...flags }: NotificationStateChange) => {
      const { data, change, marked } = await apiRequest<NotificationMarked>("/api/notifications/state", {
        method: "POST",
        body: { timeZone: browserTimeZone(), ...(all ? { all } : { items: items.map(({ key, cause }) => ({ key, cause })) }), ...flags },
      });
      await queryClient.cancelQueries({ queryKey: notificationsKey, exact: true });
      return { data: { list: data, marked }, change };
    },
    cache: (queryClient, { list }, change) => {
      queryClient.setQueryData(notificationsKey, list);
      leaveUnread(queryClient, list, change);
    },
    refetch: [unreadKey],
    errorToast: failed,
  });
}
