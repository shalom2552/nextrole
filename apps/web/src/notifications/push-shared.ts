export const swMessageTypes = {
  pushReceived: "push-received",
  pushNavigate: "push-navigate",
} as const;

function base64UrlToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function freshSubscription(manager: PushManager, publicKey: string): Promise<PushSubscription> {
  const applicationServerKey = base64UrlToUint8Array(publicKey);
  const existing = await manager.getSubscription();
  const heldKey = new Uint8Array(existing?.options.applicationServerKey ?? new ArrayBuffer(0));
  if (existing && heldKey.length === applicationServerKey.length && heldKey.every((byte, index) => byte === applicationServerKey[index])) return existing;
  await existing?.unsubscribe();
  return manager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

interface BadgingNavigator {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}

export function updateAppBadge(nav: BadgingNavigator, unread: number): Promise<void> {
  if (unread > 0 && nav.setAppBadge) return nav.setAppBadge(unread).catch(() => {});
  if (unread <= 0 && nav.clearAppBadge) return nav.clearAppBadge().catch(() => {});
  return Promise.resolve();
}

export function stripPushInboxParam(url: URL, param: string, value: string): { openInbox: boolean; clean: string } {
  if (url.searchParams.get(param) !== value) return { openInbox: false, clean: `${url.pathname}${url.search}${url.hash}` };
  url.searchParams.delete(param);
  const search = url.searchParams.toString();
  return { openInbox: true, clean: `${url.pathname}${search ? `?${search}` : ""}${url.hash}` || "/" };
}
