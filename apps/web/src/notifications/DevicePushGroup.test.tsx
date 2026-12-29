import { copy, pushBundleTag } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import { createQueryClient } from "../api/query-client";
import { DevicePushGroup } from "./DevicePushGroup";
import { closeDeviceNotifications, reconcileDeviceNotifications, restoreDevicePush } from "./push";

const words = copy.app.settings.notifications.push;
const publicKey = "BA".padEnd(87, "A");
const endpoint = "https://push.example.test/devices/browser";

interface FakeEnv {
  secure?: boolean;
  userAgent?: string;
  standalone?: boolean;
  hasPush?: boolean;
  permission?: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
  subscription?: FakeSubscription | null;
  shown?: { tag: string; close: ReturnType<typeof vi.fn> }[];
}

interface FakeSubscription {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer };
  toJSON: () => { endpoint: string; keys: { p256dh: string; auth: string } };
  unsubscribe: ReturnType<typeof vi.fn>;
}

const originalSecureContext = Object.getOwnPropertyDescriptor(window, "isSecureContext");
const originalUserAgent = Object.getOwnPropertyDescriptor(navigator, "userAgent");
const originalPushManager = Object.getOwnPropertyDescriptor(window, "PushManager");
const originalNotification = Object.getOwnPropertyDescriptor(window, "Notification");
const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");

const keyBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(88, "=")), (char) => char.charCodeAt(0)).buffer;

function makeSubscription(subEndpoint = endpoint, key = publicKey): FakeSubscription {
  return {
    endpoint: subEndpoint,
    options: { applicationServerKey: keyBytes(key) },
    toJSON: () => ({ endpoint: subEndpoint, keys: { p256dh: "p256dh-key", auth: "auth-key" } }),
    unsubscribe: vi.fn(async () => true),
  };
}

function setupBrowser(env: FakeEnv = {}) {
  let currentSub = env.subscription ?? null;
  const shown = env.shown ?? [];
  const subscribe = vi.fn(async () => {
    currentSub = makeSubscription();
    return currentSub;
  });
  const getSubscription = vi.fn(async () => currentSub);
  const getNotifications = vi.fn(async () => shown);
  const registration = {
    pushManager: { getSubscription, subscribe },
    getNotifications,
  };

  Object.defineProperty(window, "isSecureContext", { configurable: true, value: env.secure ?? true });
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: env.userAgent ?? "Mozilla/5.0 Chrome/130.0" });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query === "(display-mode: standalone)" ? (env.standalone ?? false) : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });

  if (env.hasPush === false) {
    Reflect.deleteProperty(window, "PushManager");
  } else {
    Object.defineProperty(window, "PushManager", { configurable: true, value: function PushManager() {} });
  }

  const ask = env.requestPermission ?? (async () => "granted" as NotificationPermission);
  const notification = { permission: env.permission ?? "default", requestPermission: vi.fn(async () => (notification.permission = await ask())) };
  const { requestPermission } = notification;
  Object.defineProperty(window, "Notification", { configurable: true, value: notification });

  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  });

  return { subscribe, getSubscription, requestPermission, shown };
}

function servePush(known: string[] = []) {
  const calls: { method: string; url: string }[] = [];
  const devices = new Set(known);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url });
      const asked = init?.body ? (JSON.parse(String(init.body)) as { endpoint: string }).endpoint : "";
      if (url === "/api/push/key") return Response.json({ publicKey });
      if (method === "PUT") devices.add(asked);
      if (method === "DELETE") devices.delete(asked);
      return Response.json({ subscribed: devices.has(asked) });
    }),
  );
  return { calls, devices };
}

const renderGroup = () =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Toaster />
      <DevicePushGroup />
    </QueryClientProvider>,
  );

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalSecureContext) Object.defineProperty(window, "isSecureContext", originalSecureContext);
  if (originalUserAgent) Object.defineProperty(navigator, "userAgent", originalUserAgent);
  if (originalPushManager) Object.defineProperty(window, "PushManager", originalPushManager);
  else Reflect.deleteProperty(window, "PushManager");
  if (originalNotification) Object.defineProperty(window, "Notification", originalNotification);
  else Reflect.deleteProperty(window, "Notification");
  if (originalServiceWorker) Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
  else Reflect.deleteProperty(navigator, "serviceWorker");
});

test("explains why push is unavailable over HTTP, on uninstalled iOS, in unsupported browsers, and when blocked", async () => {
  const cases: [FakeEnv, string, string][] = [
    [{ secure: false }, words.insecureTag, words.insecure],
    [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", standalone: false }, words.installRequiredTag, words.installRequired],
    [{ hasPush: false }, words.unsupportedTag, words.unsupported],
    [{ permission: "denied" }, words.deniedTag, words.denied],
  ];

  for (const [env, tag, description] of cases) {
    setupBrowser(env);
    const { unmount } = renderGroup();
    expect(await screen.findByText(tag)).toBeDefined();
    expect(screen.getByText(description)).toBeDefined();
    expect(screen.queryByRole("switch", { name: words.label })).toBeNull();
    unmount();
  }
});

test("enables push on toggle and disables only this device on toggle off", async () => {
  const browser = setupBrowser({ permission: "default" });
  const { calls } = servePush();

  renderGroup();
  const toggle = (await screen.findByRole("switch", { name: words.label })) as HTMLButtonElement;
  await waitFor(() => expect(toggle.disabled).toBe(false));
  expect(toggle.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
  expect(browser.requestPermission).toHaveBeenCalledTimes(1);
  expect(browser.subscribe).toHaveBeenCalledTimes(1);
  expect(calls.some((call) => call.method === "PUT" && call.url === "/api/push/subscriptions")).toBe(true);

  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
  expect(calls.some((call) => call.method === "DELETE" && call.url === "/api/push/subscriptions")).toBe(true);
});

test("shows denied state and toast when the user blocks permission", async () => {
  setupBrowser({ permission: "default", requestPermission: async () => "denied" });
  renderGroup();
  const toggle = (await screen.findByRole("switch", { name: words.label })) as HTMLButtonElement;
  await waitFor(() => expect(toggle.disabled).toBe(false));

  fireEvent.click(toggle);
  expect(await screen.findByText(words.deniedTag)).toBeDefined();
  expect(screen.getByText(words.denied)).toBeDefined();
  expect(screen.queryByRole("switch", { name: words.label })).toBeNull();
  expect(await screen.findByText(words.allowError)).toBeDefined();
});

test("shows no switch until it knows, then the state the server has", async () => {
  setupBrowser({ permission: "granted", subscription: makeSubscription() });
  servePush([endpoint]);
  renderGroup();
  expect(screen.getByText(words.label)).toBeDefined();
  expect(screen.queryByRole("switch")).toBeNull();
  expect((await screen.findByRole("switch", { name: words.label })).getAttribute("aria-checked")).toBe("true");
});

test("offers a retry when the state cannot be read", async () => {
  setupBrowser({ permission: "granted", subscription: makeSubscription() });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ message: "no" }, { status: 400 })),
  );
  renderGroup();
  expect(await screen.findByRole("button", { name: copy.common.retry })).toBeDefined();
  expect(screen.queryByRole("switch")).toBeNull();
});

test("a device the server forgot comes back on the next start, with the server's current key", async () => {
  const old = makeSubscription("https://push.example.test/devices/old", "BB".padEnd(87, "A"));
  const browser = setupBrowser({ permission: "granted", subscription: old });
  const { devices } = servePush();

  await restoreDevicePush();
  expect([...devices]).toEqual([]);

  window.localStorage.setItem("nextrole:push-tz", "UTC");
  await restoreDevicePush();
  expect(old.unsubscribe).toHaveBeenCalledTimes(1);
  expect(browser.subscribe).toHaveBeenCalledTimes(1);
  expect([...devices]).toEqual([endpoint]);
});

test("clears matching tray notifications and reconciles stale ones on refresh", async () => {
  const one = { tag: "followUpDue:contacts:1", close: vi.fn() };
  const two = { tag: "followUpDue:contacts:2", close: vi.fn() };
  const bundle = { tag: pushBundleTag, close: vi.fn() };
  setupBrowser({ shown: [one, two, bundle] });

  await closeDeviceNotifications([one.tag]);
  expect(one.close).toHaveBeenCalledTimes(1);
  expect(two.close).not.toHaveBeenCalled();

  await reconcileDeviceNotifications(new Set([two.tag]), 1);
  expect(two.close).not.toHaveBeenCalled();
  expect(bundle.close).not.toHaveBeenCalled();

  await reconcileDeviceNotifications(new Set(), 0);
  expect(two.close).toHaveBeenCalledTimes(1);
  expect(bundle.close).toHaveBeenCalledTimes(1);
});
