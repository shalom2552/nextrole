import { changeLabel, parseSettingsPatch, type SettingDefinition, type SettingKey, settingDefinitions } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import { accepted } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import type { SettingsStore } from "./store.js";

const changeName = ({ fullLabel, label }: SettingDefinition) => fullLabel ?? label;

export function settingsRoutes(store: SettingsStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/settings", () => store.get());

    app.patch("/api/settings", async (request) => {
      const patch = accepted(parseSettingsPatch(settingDefinitions, request.body));
      const keys = Object.keys(patch) as SettingKey[];
      return journal.record(changeLabel.changedFields(keys.map((key) => changeName(settingDefinitions[key]))), (tx) => store.update(tx, patch));
    });
  };
}
