import { copy, type Notification, type NotificationList, type NotificationMarked, type NotificationRef, sameNotification } from "@nextrole/shared";
import { type QueryClient, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiRequest, browserTimeZone } from "../api/client";
import { notificationsKey } from "../api/keys";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";
import { useUndoableMutation } from "../undo/undo";
import { closeDeviceNotifications } from "./push";

const unreadKey = [...notificationsKey, "unread"];

const listPath = (unread: boolean) => `/api/notifications?timeZone=${encodeURIComponent(browserTimeZone())}${unread ? "&unread=true" : ""}`;

const stateKey = [...notificationsKey, "state"];

function marked(notification: Notification, changes: readonly NotificationStateChange[]): Notification {
  const read = changes.reduce((now, change) => (change.read !== undefined && (change.all || change.items.some((item) => sameNotification(item, notification))) ? change.read : now), notification.read);
  return read === notification.read ? notification : { ...notification, read };
}

function useMarking(): (list: NotificationList) => NotificationList {
  const marking = useMutationState({ filters: { mutationKey: stateKey, status: "pending" }, select: (mutation) => mutation.state.variables as NotificationStateChange });
  return useCallback(
    (list: NotificationList) => {
      if (marking.length === 0) return list;
      const notifications = list.notifications.map((notification) => marked(notification, marking));
      const turned = notifications.reduce((sum, notification, at) => sum + Number(list.notifications[at]?.read) - Number(notification.read), 0);
      return { ...list, notifications, unread: list.unread + turned };
    },
    [marking],
  );
}

export function useNotifications() {
  return useQueryRefetchedAtNext<NotificationList>(notificationsKey, listPath(false), { select: useMarking() });
}

export function useUnreadNotifications() {
  return useQuery({ queryKey: unreadKey, queryFn: () => apiRequest<NotificationList>(listPath(true)), select: useMarking() });
}

type Flags = { read: boolean; dismissed?: never } | { dismissed: boolean; read?: never };

type NotificationStateChange = Flags & ({ items: readonly NotificationRef[]; all?: never; undo?: boolean } | { all: true; items?: never; undo?: never });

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
    mutationKey: stateKey,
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
      if (change.read === true || change.dismissed === true) {
        void closeDeviceNotifications(change.all ? "all" : change.items.map((item) => item.key));
      }
    },
    said: { kind: "edited" },
    refetch: [unreadKey],
    errorToast: failed,
  });
}
