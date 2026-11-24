import { copy, type Notification, type NotificationList, type Written } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, browserTimeZone } from "../api/client";
import { notificationsKey } from "../api/keys";
import { useRefetchAt } from "../entities/use-refetch-when-due";
import { useUndoableMutation } from "../undo/undo";

export function useNotifications() {
  const query = useQuery({
    queryKey: notificationsKey,
    queryFn: () => apiRequest<NotificationList>(`/api/notifications?timeZone=${encodeURIComponent(browserTimeZone())}`),
  });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, query.refetch);
  return query;
}

type Flags = { read: boolean; dismissed?: never } | { dismissed: boolean; read?: never };

export type NotificationStateChange = Flags & ({ items: readonly Pick<Notification, "key" | "cause">[]; all?: never } | { all: true; items?: never });

const words = copy.app.notifications;

function failed({ read, dismissed, all }: NotificationStateChange): string {
  if (all) return words.markAllReadError;
  if (dismissed !== undefined) return dismissed ? words.dismissError : copy.app.undo.error;
  return read ? words.markReadError : words.markUnreadError;
}

export function useNotificationState() {
  return useUndoableMutation({
    mutationFn: ({ items, all, ...flags }: NotificationStateChange) =>
      apiRequest<Written<NotificationList>>("/api/notifications/state", {
        method: "POST",
        body: { timeZone: browserTimeZone(), ...(all ? { all } : { items: items.map(({ key, cause }) => ({ key, cause })) }), ...flags },
      }),
    cache: (queryClient, list) => queryClient.setQueryData(notificationsKey, list),
    refetch: [],
    errorToast: failed,
  });
}
