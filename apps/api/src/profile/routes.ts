import { changeLabel, copy, currencyKey, parseProfilePatch, profileFields } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import type { ProfileStore } from "./store.js";

const labels = copy.app.settings.profile;

function profileLabel(keys: readonly string[]): string {
  const named = keys.map((key) => (key === currencyKey ? labels.currency : (profileFields.find((field) => field.key === key)?.label ?? key)));
  return changeLabel.changedWhole({ text: named.join(", "), user: false }, "changed");
}

export function profileRoutes(db: Db, store: ProfileStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/profile", () => store.get(db));

    app.patch("/api/profile", async (request) => {
      const patch = parseProfilePatch(request.body);
      if (!patch.ok) throw new Refusal(400, patch.message, patch.errors);
      return journal.record(profileLabel(Object.keys(patch.value)), (tx) => store.update(tx, patch.value));
    });
  };
}
