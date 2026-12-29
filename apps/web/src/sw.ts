import type { PushMessage } from "@nextrole/shared";
import { copy } from "@nextrole/shared/copy";
import { isRecord } from "@nextrole/shared/parse";
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { freshSubscription, swMessageTypes, updateAppBadge } from "./notifications/push-shared";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0];
};

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/api\//] }));

interface NotificationPayloadData {
  url: string;
  key?: string;
  cause?: string;
}

const fallback = copy.app.notifications.push;

function parseMessage(data: PushMessageData | null): PushMessage {
  if (!data) return { title: fallback.fallbackTitle, body: fallback.fallbackBody, tag: "nextrole-fallback", url: "/", unread: 1 };
  try {
    const raw: unknown = data.json();
    if (isRecord(raw) && typeof raw.title === "string" && typeof raw.body === "string" && typeof raw.tag === "string" && typeof raw.url === "string") {
      return {
        title: raw.title,
        body: raw.body,
        tag: raw.tag,
        url: raw.url,
        unread: typeof raw.unread === "number" ? raw.unread : 1,
        ...(typeof raw.key === "string" && { key: raw.key }),
        ...(typeof raw.cause === "string" && { cause: raw.cause }),
      };
    }
  } catch {}
  return { title: fallback.fallbackTitle, body: fallback.fallbackBody, tag: "nextrole-fallback", url: "/", unread: 1 };
}

async function tellWindows() {
  for (const client of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) client.postMessage({ type: swMessageTypes.pushReceived });
}

self.addEventListener("push", (event) => {
  const message = parseMessage(event.data);
  const data: NotificationPayloadData = {
    url: message.url,
    ...(message.key !== undefined && { key: message.key }),
    ...(message.cause !== undefined && { cause: message.cause }),
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(message.title, {
        body: message.body,
        tag: message.tag,
        renotify: true,
        icon: "/pwa-192x192.png",
        badge: "/pwa-64x64.png",
        data,
      } as NotificationOptions),
      updateAppBadge(self.navigator as WorkerNavigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }, message.unread),
      tellWindows(),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = isRecord(event.notification.data) ? event.notification.data : {};
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  const key = typeof data.key === "string" ? data.key : undefined;
  const cause = typeof data.cause === "string" ? data.cause : undefined;

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        existing.postMessage({ type: swMessageTypes.pushNavigate, url });
        await existing.focus().catch(() => {});
      } else {
        await self.clients.openWindow(url);
      }
      if (!key || !cause) return;
      await fetch("/api/notifications/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", items: [{ key, cause }], read: true }),
      }).catch(() => {});
      await tellWindows();
    })(),
  );
});

interface PushSubscriptionChangeEvent extends ExtendableEvent {
  readonly oldSubscription?: PushSubscription | null;
}

self.addEventListener("pushsubscriptionchange", (event) => {
  const change = event as PushSubscriptionChangeEvent;
  change.waitUntil(
    (async () => {
      const oldEndpoint = change.oldSubscription?.endpoint;
      const response = await fetch("/api/push/key");
      if (!response.ok) return;
      const { publicKey } = (await response.json()) as { publicKey: string };
      const json = (await freshSubscription(self.registration.pushManager, publicKey)).toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;
      await fetch("/api/push/subscriptions", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        }),
      });
      if (oldEndpoint && oldEndpoint !== json.endpoint) {
        await fetch("/api/push/subscriptions", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: oldEndpoint }),
        });
      }
    })().catch(() => {}),
  );
});
