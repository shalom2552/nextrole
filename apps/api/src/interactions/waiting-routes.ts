import { applicationType, type Settings, type StageCounts, type WaitingRows, waitingRows } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { JournalReader } from "../journal/journal.js";
import type { LoadStageCounts, LoadWaiting } from "./waiting-list.js";

interface WaitingLoads {
  list: LoadWaiting;
  stageCounts: LoadStageCounts;
}

export function waitingRoutes(db: Db, load: WaitingLoads, settings: (db: JournalReader) => Promise<Settings>, now: () => Date) {
  return async (app: FastifyInstance) => {
    app.get("/api/waiting", async (): Promise<WaitingRows> => {
      const { quietDays } = await settings(db);
      return waitingRows((await load.list(db, now(), quietDays)).list);
    });

    app.get(`/api/entities/${applicationType.slug}/stage-counts`, async (): Promise<StageCounts> => {
      const { quietDays } = await settings(db);
      return load.stageCounts(db, now(), quietDays);
    });
  };
}
