import { isRecord, pushInboxParam, pushInboxValue } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { notificationsKey, pushStatusKey } from "../api/keys";
import type { createAppRouter } from "../router";
import { inboxRequest } from "./open";
import { restoreDevicePush } from "./push";
import { stripPushInboxParam, swMessageTypes } from "./push-shared";

export function PushSync({ router }: { router: ReturnType<typeof createAppRouter> }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    void restoreDevicePush().then(() => queryClient.invalidateQueries({ queryKey: pushStatusKey }));
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (!isRecord(data) || typeof data.type !== "string") return;
      if (data.type === swMessageTypes.pushReceived) {
        void queryClient.invalidateQueries({ queryKey: notificationsKey });
        return;
      }
      if (data.type === swMessageTypes.pushNavigate && typeof data.url === "string" && data.url.startsWith("/")) {
        void queryClient.invalidateQueries({ queryKey: notificationsKey });
        const { openInbox, clean } = stripPushInboxParam(new URL(data.url, window.location.origin), pushInboxParam, pushInboxValue);
        router.history.push(clean);
        if (openInbox) inboxRequest.ask();
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [queryClient, router]);

  return null;
}
