import {
  changeLabel,
  copy,
  type EntityType,
  entityTypeOf,
  isSameSetting,
  isUuid,
  parseViewDraft,
  parseViewPatch,
  pickRecordType,
  type SavedView,
  type SavedViewPatch,
  viewGone,
} from "@nextrole/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { refusingViolations } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import { queryOf } from "../query.js";
import { type ViewStore, viewViolations } from "./store.js";

interface IdParams {
  id: string;
}

const refusing = <T>(write: () => Promise<T>) => refusingViolations(viewViolations, write);

// A patch that changes the state as well as the name is an edit, named as the view is now called.
function patchLabel(current: SavedView, patch: SavedViewPatch): string {
  const renamed = patch.name !== undefined && patch.name !== current.name;
  const edited = patch.state !== undefined && !isSameSetting(patch.state, current.state);
  if (renamed && !edited) return changeLabel.renamed(current.name, patch.name as string);
  return changeLabel.edited(copy.terms.view, renamed ? (patch.name as string) : current.name);
}

// Only the shape of a view is checked: it may name fields and options that are gone, and the list drops those as it
// reads the view.
export function viewRoutes(db: Db, store: ViewStore, journal: Journal) {
  async function findView(params: IdParams, reply: FastifyReply): Promise<SavedView | undefined> {
    const found = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!found) reply.code(404).send({ message: viewGone });
    return found;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { entityType?: string } }>("/api/views", { schema: queryOf("entityType") }, async (request, reply) => {
      const { entityType } = request.query;
      const type = entityTypeOf(entityType);
      if (!type) return reply.code(400).send({ message: entityType === undefined ? pickRecordType : copy.server.unknownRecordTypeError(entityType) });
      return store.list(db, type.slug);
    });

    app.post("/api/views", async (request, reply) => {
      const parsed = parseViewDraft(request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const draft = parsed.value;
      return refusing(() => journal.record(changeLabel.added(copy.terms.view, draft.name), (tx) => store.create(tx, draft)));
    });

    app.patch<{ Params: IdParams }>("/api/views/:id", async (request, reply) => {
      const current = await findView(request.params, reply);
      if (!current) return reply;
      // Known: the store refuses to read a view of an unknown type.
      const parsed = parseViewPatch(request.body, entityTypeOf(current.entityType) as EntityType);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const patch = parsed.value;
      return refusing(() => journal.record(patchLabel(current, patch), (tx) => store.update(tx, current.id, patch)));
    });

    app.delete<{ Params: IdParams }>("/api/views/:id", async (request, reply) => {
      const current = await findView(request.params, reply);
      if (!current) return reply;
      return journal.record(changeLabel.deleted(copy.terms.view, current.name), (tx) => store.remove(tx, current.id));
    });
  };
}
