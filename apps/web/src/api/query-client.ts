import { onlineManager, QueryClient } from "@tanstack/react-query";
import { isTransient } from "./client";

const maxRetries = 2;

// Offline, a read retried would only fail again; the query refetches when the connection is back.
export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < maxRetries && isTransient(error) && navigator.onLine;
}

export function createQueryClient(): QueryClient {
  // TanStack assumes online until an `offline` event, and an app opened offline never gets one: the `online` event
  // would then change nothing, and no query would refetch on reconnect.
  onlineManager.setOnline(navigator.onLine);
  return new QueryClient({
    defaultOptions: {
      // "online" (the default) pauses every request while the browser says it is offline, so a page opened offline
      // (the app is a PWA) shows its skeleton forever and a save never ends. Run them, and let them fail into the
      // error states every screen already has.
      // Under "always", TanStack's default for `refetchOnReconnect` turns false, so it is set here.
      queries: { networkMode: "always", retry: shouldRetry, refetchOnReconnect: true },
      mutations: { networkMode: "always", retry: false },
    },
  });
}
