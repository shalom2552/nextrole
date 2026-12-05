import { changeLabel, parseDashboard, parseOptionsEdit } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { accepted } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import type { DashboardStore, OptionsSet } from "./store.js";

export function dashboardRoutes(db: Db, store: DashboardStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/dashboard", () => store.get(db));

    app.put("/api/dashboard", async (request) => {
      const layout = accepted(parseDashboard(request.body));
      return journal.record(changeLabel.dashboardSaved, (tx) => store.save(tx, layout));
    });

    app.patch("/api/dashboard", async (request) => {
      const edit = accepted(parseOptionsEdit(request.body));
      const { data, change } = await journal.record(
        async (_tx, set: OptionsSet) => set.label,
        (tx) => store.setOptions(tx, edit),
      );
      return { data: data.dashboard, change };
    });
  };
}
