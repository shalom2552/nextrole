import type { Settings, WaitingList } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { JournalReader } from "../journal/journal.js";
import type { LoadWaiting } from "./waiting-list.js";

export function waitingRoutes(db: Db, load: LoadWaiting, settings: (db: JournalReader) => Promise<Settings>, now: () => Date) {
  return async (app: FastifyInstance) => {
    app.get("/api/waiting", async (): Promise<WaitingList> => {
      const { quietDays } = await settings(db);
      return (await load(db, now(), quietDays)).list;
    });
  };
}
