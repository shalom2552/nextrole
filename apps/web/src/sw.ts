import type { PushMessage } from "@nextrole/shared";
import { copy } from "@nextrole/shared/copy";
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { base64UrlToUint8Array, isPlainRecord, swMessageTypes, updateAppBadge } from "./notifications/push-shared";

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
    if (isPlainRecord(raw) && typeof raw.title === "string" && typeof raw.body === "string" && typeof raw.tag === "string" && typeof raw.url === "string") {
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
        icon: "/pwa-192x192.png",
        badge: "/pwa-64x64.png",
        data,
      }),
      updateAppBadge(self.navigator as WorkerNavigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }, message.unread),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const client of clients) client.postMessage({ type: swMessageTypes.pushReceived });
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = isPlainRecord(event.notification.data) ? event.notification.data : {};
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  const key = typeof data.key === "string" ? data.key : undefined;
  const cause = typeof data.cause === "string" ? data.cause : undefined;

  event.waitUntil(
    (async () => {
      const markRead =
        key && cause
          ? fetch("/api/notifications/state", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
                items: [{ key, cause }],
                read: true,
              }),
            }).catch(() => {})
          : Promise.resolve();

      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        await markRead;
        existing.postMessage({ type: swMessageTypes.pushNavigate, url });
        await existing.focus();
      } else {
        await Promise.all([markRead, self.clients.openWindow(url)]);
      }
    })(),
  );
});

interface PushSubscriptionChangeEvent extends ExtendableEvent {
  readonly oldSubscription?: PushSubscription | null;
  readonly newSubscription?: PushSubscription | null;
}

self.addEventListener("pushsubscriptionchange", (event) => {
  const change = event as PushSubscriptionChangeEvent;
  change.waitUntil(
    (async () => {
      const oldEndpoint = change.oldSubscription?.endpoint;
      let subscription = change.newSubscription ?? null;
      if (!subscription) {
        let applicationServerKey: BufferSource | null = change.oldSubscription?.options.applicationServerKey ?? null;
        if (!applicationServerKey) {
          const response = await fetch("/api/push/key");
          if (!response.ok) return;
          const body = (await response.json()) as { publicKey?: string };
          if (!body.publicKey) return;
          applicationServerKey = base64UrlToUint8Array(body.publicKey);
        }
        subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      }
      const json = subscription.toJSON();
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
