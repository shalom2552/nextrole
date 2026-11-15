import { QueryClient } from "@tanstack/react-query";
import { isTransient } from "./client";

const maxRetries = 2;

// Offline, a read retried would only fail again; the query refetches when the connection is back.
export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < maxRetries && isTransient(error) && navigator.onLine;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // "online" (the default) pauses every request while the browser says it is offline, so a page opened offline
      // (the app is a PWA) shows its skeleton forever and a save never ends. Run them, and let them fail into the
      // error states every screen already has.
      queries: { networkMode: "always", retry: shouldRetry, refetchOnReconnect: true },
      mutations: { networkMode: "always", retry: false },
    },
  });
}
