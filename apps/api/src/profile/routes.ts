import { changeLabel, copy, currencyKey, parseProfilePatch, type ProfilePatch, profileFields } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { accepted } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import type { ProfileStore } from "./store.js";

const labelOf: Record<keyof ProfilePatch, string> = {
  ...(Object.fromEntries(profileFields.map((field) => [field.key, field.label])) as Record<(typeof profileFields)[number]["key"], string>),
  [currencyKey]: copy.app.settings.profile.currency,
};

export function profileRoutes(db: Db, store: ProfileStore, journal: Journal) {
  return async (app: FastifyInstance) => {
    app.get("/api/profile", () => store.get(db));

    app.patch("/api/profile", async (request) => {
      const patch = accepted(parseProfilePatch(request.body));
      return journal.record(changeLabel.changedFields((Object.keys(patch) as (keyof ProfilePatch)[]).map((key) => labelOf[key])), (tx) => store.update(tx, patch));
    });
  };
}
