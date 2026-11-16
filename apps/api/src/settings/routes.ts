import { changeLabel, parseSettingsPatch, type SettingKey, settingDefinitions } from "@jobtracker/shared";
import type { FastifyInstance } from "fastify";
import type { Journal } from "../journal/journal.js";
import type { SettingsStore } from "./store.js";

function settingsLabel(keys: readonly SettingKey[]): string {
  const labels = keys.map((key) => settingDefinitions[key].label);
  return changeLabel.changedWhole({ text: labels.join(", "), user: false }, "changed");
}

export function settingsRoutes(store: SettingsStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/settings", () => store.get());

    app.patch("/api/settings", async (request, reply) => {
      const patch = parseSettingsPatch(settingDefinitions, request.body);
      if (!patch.ok) return reply.code(400).send({ message: patch.message });
      const keys = Object.keys(patch.value) as SettingKey[];
      return journal.record(settingsLabel(keys), (tx) => store.update(tx, patch.value));
    });
  };
}
