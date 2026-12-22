import { pushBundleTag } from "@nextrole/shared";
import { apiRequest, browserTimeZone } from "../api/client";
import { base64UrlToUint8Array, updateAppBadge } from "./push-shared";

export type PushSupport = "supported" | "insecure" | "installRequired" | "unsupported" | "denied";

export type EnablePushResult = { ok: true } | { ok: false; reason: "denied" | "dismissed" | "error"; error?: unknown };

const timeZoneStorageKey = "nextrole:push-tz";

function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
}

function isStandaloneMode(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

export function detectPushSupport(): PushSupport {
  if (!window.isSecureContext) return "insecure";
  if (isIosDevice() && !isStandaloneMode()) return "installRequired";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "supported";
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error("incomplete push subscription");
  const timeZone = browserTimeZone();
  await apiRequest<{ subscribed: true }>("/api/push/subscriptions", {
    method: "PUT",
    body: { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }, timeZone },
  });
  try {
    window.localStorage.setItem(timeZoneStorageKey, timeZone);
  } catch {}
}

export async function readDevicePushStatus(): Promise<{ support: PushSupport; subscribed: boolean }> {
  const support = detectPushSupport();
  if (support !== "supported" || Notification.permission !== "granted") return { support, subscribed: false };
  const registration = await getRegistration();
  if (!registration?.pushManager) return { support, subscribed: false };
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return { support, subscribed: false };
  try {
    const { subscribed } = await apiRequest<{ subscribed: boolean }>("/api/push/status", {
      method: "POST",
      body: { endpoint: subscription.endpoint },
    });
    return { support, subscribed };
  } catch {
    return { support, subscribed: false };
  }
}

export async function enableDevicePush(): Promise<EnablePushResult> {
  try {
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission === "denied") return { ok: false, reason: "denied" };
    if (permission !== "granted") return { ok: false, reason: "dismissed" };

    const registration = (await getRegistration()) ?? (await navigator.serviceWorker.ready);
    const { publicKey } = await apiRequest<{ publicKey: string }>("/api/push/key");
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToUint8Array(publicKey),
      }));
    await saveSubscription(subscription);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: "error", error };
  }
}

export async function disableDevicePush(): Promise<void> {
  const registration = await getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await apiRequest<{ subscribed: false }>("/api/push/subscriptions", {
    method: "DELETE",
    body: { endpoint: subscription.endpoint },
  });
  await subscription.unsubscribe();
  try {
    window.localStorage.removeItem(timeZoneStorageKey);
  } catch {}
}

export async function syncDevicePushTimeZone(): Promise<void> {
  if (detectPushSupport() !== "supported" || Notification.permission !== "granted") return;
  const currentZone = browserTimeZone();
  try {
    if (window.localStorage.getItem(timeZoneStorageKey) === currentZone) return;
  } catch {}
  const registration = await getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  try {
    const { subscribed } = await apiRequest<{ subscribed: boolean }>("/api/push/status", {
      method: "POST",
      body: { endpoint: subscription.endpoint },
    });
    if (subscribed) await saveSubscription(subscription);
  } catch {}
}

export async function closeDeviceNotifications(tags: readonly string[] | "all"): Promise<void> {
  const registration = await getRegistration();
  if (!registration?.getNotifications) return;
  try {
    const shown = await registration.getNotifications();
    const match = tags === "all" ? null : new Set(tags);
    for (const notification of shown) {
      if (match === null || match.has(notification.tag)) notification.close();
    }
  } catch {}
}

export async function reconcileDeviceNotifications(unreadKeys: ReadonlySet<string>, unreadCount: number, listComplete = true): Promise<void> {
  void updateAppBadge(navigator as Navigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }, unreadCount);

  const registration = await getRegistration();
  if (!registration?.getNotifications) return;
  try {
    const shown = await registration.getNotifications();
    for (const notification of shown) {
      if (!notification.tag) continue;
      if (notification.tag === pushBundleTag) {
        if (unreadCount === 0) notification.close();
      } else if (listComplete && !unreadKeys.has(notification.tag)) {
        notification.close();
      }
    }
  } catch {}
}
