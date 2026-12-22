import { copy, pushBundleTag } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import { DevicePushGroup } from "./DevicePushGroup";
import { closeDeviceNotifications, reconcileDeviceNotifications } from "./push";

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
  toJSON: () => { endpoint: string; keys: { p256dh: string; auth: string } };
  unsubscribe: ReturnType<typeof vi.fn>;
}

const originalSecureContext = Object.getOwnPropertyDescriptor(window, "isSecureContext");
const originalUserAgent = Object.getOwnPropertyDescriptor(navigator, "userAgent");
const originalPushManager = Object.getOwnPropertyDescriptor(window, "PushManager");
const originalNotification = Object.getOwnPropertyDescriptor(window, "Notification");
const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");

function makeSubscription(subEndpoint = endpoint): FakeSubscription {
  return {
    endpoint: subEndpoint,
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

  const requestPermission = vi.fn(env.requestPermission ?? (async () => "granted" as NotificationPermission));
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: { permission: env.permission ?? "default", requestPermission },
  });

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
  const cases: [FakeEnv, string][] = [
    [{ secure: false }, words.insecure],
    [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", standalone: false }, words.installRequired],
    [{ hasPush: false }, words.unsupported],
    [{ permission: "denied" }, words.denied],
  ];

  for (const [env, expected] of cases) {
    setupBrowser(env);
    const { unmount } = render(<DevicePushGroup />);
    const toggle = (await screen.findByRole("switch", { name: words.label })) as HTMLButtonElement;
    await waitFor(() => expect(toggle.disabled).toBe(true));
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    const descriptionId = toggle.getAttribute("aria-describedby");
    expect(descriptionId ? document.getElementById(descriptionId)?.textContent : null).toBe(expected);
    unmount();
  }
});

test("enables push on toggle and disables only this device on toggle off", async () => {
  const browser = setupBrowser({ permission: "default" });
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (method === "GET" && url === "/api/push/key") return Response.json({ publicKey });
      if (method === "PUT" && url === "/api/push/subscriptions") return Response.json({ subscribed: true });
      if (method === "DELETE" && url === "/api/push/subscriptions") return Response.json({ subscribed: false });
      return Response.json({ message: "not found" }, { status: 404 });
    }),
  );

  render(<DevicePushGroup />);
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
  render(
    <>
      <Toaster />
      <DevicePushGroup />
    </>,
  );
  const toggle = (await screen.findByRole("switch", { name: words.label })) as HTMLButtonElement;
  await waitFor(() => expect(toggle.disabled).toBe(false));

  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.disabled).toBe(true));
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  const descriptionId = toggle.getAttribute("aria-describedby");
  expect(descriptionId ? document.getElementById(descriptionId)?.textContent : null).toBe(words.denied);
  expect(await screen.findByText(words.allowError)).toBeDefined();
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
