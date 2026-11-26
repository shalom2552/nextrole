import { changeLabel, parseDashboardEdit } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { Journal } from "../journal/journal.js";
import type { DashboardStore, Edited } from "./store.js";

export function dashboardRoutes(db: Db, store: DashboardStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/dashboard", () => store.get(db));

    app.patch("/api/dashboard", async (request, reply) => {
      const parsed = parseDashboardEdit(request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message });
      const edit = parsed.value;
      const { data, change } = await journal.record(
        async (_tx, edited: Edited) => edited.label,
        (tx) => store.edit(tx, edit),
      );
      return { data: data.dashboard, change };
    });

    app.delete("/api/dashboard", () => journal.record(changeLabel.dashboardReset, (tx) => store.reset(tx)));
  };
}
