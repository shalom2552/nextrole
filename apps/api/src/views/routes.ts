import {
  changeLabel,
  copy,
  type EntityType,
  entityTypeOf,
  isSameSetting,
  isUuid,
  parseViewDraft,
  parseViewOrder,
  parseViewPatch,
  type SavedView,
  type SavedViewPatch,
  viewGone,
  viewOrderPath,
} from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations, accepted } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import { queryOf } from "../query.js";
import { type ViewStore, viewViolations } from "./store.js";

interface IdParams {
  id: string;
}

const refusing = <T>(write: () => Promise<T>) => refusingViolations(viewViolations, write);

function patchLabel(current: SavedView, patch: SavedViewPatch): string {
  const renamed = patch.name !== undefined && patch.name !== current.name;
  const edited = patch.state !== undefined && !isSameSetting(patch.state, current.state);
  if (renamed && !edited) return changeLabel.renamed(current.name, patch.name as string);
  return changeLabel.edited(copy.terms.view, renamed ? (patch.name as string) : current.name);
}

export function viewRoutes(db: Db, store: ViewStore, journal: Journal) {
  async function findView(params: IdParams): Promise<SavedView> {
    const found = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!found) throw new Refusal(404, viewGone);
    return found;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { entityType?: string } }>("/api/views", { schema: queryOf("entityType") }, async (request) => {
      const { entityType } = request.query;
      const type = entityTypeOf(entityType);
      if (!type) throw new Refusal(400, entityType === undefined ? copy.server.pickRecordTypeError : copy.server.unknownRecordTypeError(entityType));
      return store.list(db, type.slug);
    });

    app.post("/api/views", async (request) => {
      const draft = accepted(parseViewDraft(request.body));
      return refusing(() => journal.record(changeLabel.added(copy.terms.view, draft.name), (tx) => store.create(tx, draft)));
    });

    app.put(viewOrderPath, async (request) => {
      const { entityType, ids } = accepted(parseViewOrder(request.body));
      const { labels } = entityTypeOf(entityType) as EntityType;
      return journal.record(changeLabel.changedWhole({ text: copy.changes.typeViews(labels), user: false }, "reordered"), (tx) => store.reorder(tx, entityType, ids));
    });

    app.patch<{ Params: IdParams }>("/api/views/:id", async (request) => {
      const current = await findView(request.params);
      const patch = accepted(parseViewPatch(request.body, entityTypeOf(current.entityType) as EntityType));
      return refusing(() => journal.record(patchLabel(current, patch), (tx) => store.update(tx, current.id, patch)));
    });

    app.delete<{ Params: IdParams }>("/api/views/:id", async (request) => {
      const current = await findView(request.params);
      return journal.record(changeLabel.deleted(copy.terms.view, current.name), (tx) => store.remove(tx, current.id));
    });
  };
}
