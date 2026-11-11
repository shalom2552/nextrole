import { parseSettingsPatch, settingDefinitions } from "@jobtracker/shared";
import type { FastifyInstance } from "fastify";
import type { SettingsStore } from "./store.js";

export function settingsRoutes(store: SettingsStore) {
  return async (app: FastifyInstance) => {
    app.get("/api/settings", () => store.get());

    app.patch("/api/settings", async (request, reply) => {
      const patch = parseSettingsPatch(settingDefinitions, request.body);
      if (!patch.ok) return reply.code(400).send({ message: patch.message });
      return store.update(patch.value);
    });
  };
}
