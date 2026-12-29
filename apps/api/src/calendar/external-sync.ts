import type { Db } from "../db/database.js";
import { runAlone } from "../db/run-alone.js";
import type { ExternalCalendarStore } from "./external-store.js";

export interface ExternalCalendarSyncer {
  start: () => void;
  stop: () => void;
}

const defaultIntervalMs = 15 * 60_000;

export function createExternalCalendarSyncer(db: Db, store: ExternalCalendarStore, onError: (error: unknown) => void, intervalMs = defaultIntervalMs): ExternalCalendarSyncer {
  let started = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function schedule() {
    if (!started || timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, intervalMs);
    timer.unref?.();
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      await runAlone(db, "external-calendar-sync", () => store.syncAll(onError));
    } catch (error) {
      onError(error);
    } finally {
      running = false;
      schedule();
    }
  }

  return {
    start() {
      if (started) return;
      started = true;
      void run();
    },
    stop() {
      started = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
