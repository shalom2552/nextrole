import type { Notification, NotificationList, Written } from "@nextrole/shared";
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

export function useMarkRead() {
  return useUndoableMutation({
    mutationFn: (notifications: readonly Pick<Notification, "key" | "cause">[]) =>
      apiRequest<Written<NotificationList>>("/api/notifications/state", {
        method: "POST",
        body: { timeZone: browserTimeZone(), items: notifications.map(({ key, cause }) => ({ key, cause })), read: true },
      }),
    cache: (queryClient, list) => queryClient.setQueryData(notificationsKey, list),
    refetch: [],
  });
}
