import { pushBundleTag } from "@nextrole/shared";
import { apiRequest, browserTimeZone } from "../api/client";
import { freshSubscription, updateAppBadge } from "./push-shared";

export type PushSupport = "supported" | "insecure" | "installRequired" | "unsupported" | "denied";

export interface DevicePushStatus {
  support: PushSupport;
  subscribed: boolean;
}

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

async function heldSubscription(): Promise<PushSubscription | null> {
  return (await (await getRegistration())?.pushManager?.getSubscription()) ?? null;
}

async function isKnown({ endpoint }: PushSubscription): Promise<boolean> {
  return (await apiRequest<{ subscribed: boolean }>("/api/push/status", { method: "POST", body: { endpoint } })).subscribed;
}

async function subscribeDevice(): Promise<void> {
  const registration = (await getRegistration()) ?? (await navigator.serviceWorker.ready);
  const { publicKey } = await apiRequest<{ publicKey: string }>("/api/push/key");
  await saveSubscription(await freshSubscription(registration.pushManager, publicKey));
}

function savedTimeZone(): string | null {
  try {
    return window.localStorage.getItem(timeZoneStorageKey);
  } catch {
    return null;
  }
}

function forgetTimeZone() {
  try {
    window.localStorage.removeItem(timeZoneStorageKey);
  } catch {}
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

const canPush = () => detectPushSupport() === "supported" && Notification.permission === "granted";

export async function readDevicePushStatus(): Promise<DevicePushStatus> {
  const support = detectPushSupport();
  const subscription = canPush() ? await heldSubscription() : null;
  return { support, subscribed: subscription !== null && (await isKnown(subscription)) };
}

export async function enableDevicePush(): Promise<boolean> {
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return false;
  await subscribeDevice();
  return true;
}

export async function disableDevicePush(): Promise<void> {
  const subscription = await heldSubscription();
  if (subscription) {
    await apiRequest<{ subscribed: false }>("/api/push/subscriptions", { method: "DELETE", body: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe();
  }
  forgetTimeZone();
}

export async function restoreDevicePush(): Promise<void> {
  const savedZone = savedTimeZone();
  if (savedZone === null || !canPush()) return;
  try {
    const subscription = await heldSubscription();
    if (!subscription || !(await isKnown(subscription))) await subscribeDevice();
    else if (savedZone !== browserTimeZone()) await saveSubscription(subscription);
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
