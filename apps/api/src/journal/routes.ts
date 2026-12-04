import type { FastifyInstance } from "fastify";
import { Refusal } from "../errors.js";
import type { Journal, UndoResult } from "./journal.js";

const statusByReason = { not_found: 404, already_undone: 409, conflict: 409 } as const;

function answer(result: UndoResult, done: "undone" | "redone" = "undone") {
  if (result.ok) return { [done]: result.change };
  if (result.reason === "nothing") return { nothing: result.message };
  throw new Refusal(statusByReason[result.reason], result.message);
}

export function journalRoutes(journal: Journal) {
  return async (app: FastifyInstance) => {
    app.post("/api/changes/undo-latest", async () => answer(await journal.undoLatest()));

    app.post("/api/changes/redo-latest", async () => answer(await journal.redoLatest(), "redone"));

    app.post<{ Params: { id: string } }>("/api/changes/:id/undo", async (request) => answer(await journal.undo(request.params.id)));
  };
}
