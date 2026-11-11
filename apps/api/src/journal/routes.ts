import type { FastifyInstance, FastifyReply } from "fastify";
import type { Journal, UndoResult } from "./journal.js";

const statusByReason = { not_found: 404, already_undone: 409, conflict: 409 } as const;

function send(reply: FastifyReply, result: UndoResult) {
  if (result.ok) return { undone: result.change };
  return reply.code(statusByReason[result.reason]).send({ message: result.message });
}

export function journalRoutes(journal: Journal) {
  return async (app: FastifyInstance) => {
    app.post("/api/changes/undo-latest", async (_request, reply) => send(reply, await journal.undoLatest()));

    app.post<{ Params: { id: string } }>("/api/changes/:id/undo", async (request, reply) =>
      send(reply, await journal.undo(request.params.id)),
    );
  };
}
