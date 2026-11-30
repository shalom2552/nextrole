import {
  changeLabel,
  copy,
  isUuid,
  listName,
  parseOptionListSave,
  parseOptionName,
  parseUserListCreate,
  named,
  optionNameTaken,
  type OptionUsages,
  parseUserListPatch,
} from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations, accepted } from "../errors.js";
import type { Journal } from "../journal/journal.js";
import type { OptionListStore } from "./store.js";
import { titleTaken, type UserListStore } from "./user-lists.js";
import { userListTitleUnique } from "./user-tables.js";

interface ListParams {
  slug: string;
}

interface OptionParams extends ListParams {
  id: string;
}

export function optionListRoutes(db: Db, stores: readonly OptionListStore[], userLists: UserListStore, journal: Journal) {
  const bySlug = new Map(stores.map((store) => [store.definition.slug, store]));

  async function find(slug: string): Promise<OptionListStore> {
    const list = bySlug.get(slug) ?? (isUuid(slug) ? await userLists.get(db, slug).then((found) => found && userLists.options(found)) : undefined);
    if (!list) throw new Refusal(404, copy.server.optionLists.noListError(slug));
    return list;
  }

  async function findUserList(slug: string, verb: "renamed" | "deleted") {
    if (bySlug.has(slug)) throw new Refusal(409, copy.server.optionLists.builtInError(verb));
    const list = isUuid(slug) ? await userLists.get(db, slug) : undefined;
    if (!list) throw new Refusal(404, copy.server.optionLists.noListError(slug));
    return list;
  }

  const refusingTitle = <T>(write: () => Promise<T>) => refusingViolations({ [userListTitleUnique]: titleTaken() }, write);
  const refusingName = <T>(store: OptionListStore, message: string, write: () => Promise<T>) =>
    refusingViolations({ [store.nameUnique]: message }, write);

  return async (app: FastifyInstance) => {
    app.get("/api/option-lists", async () => userLists.all(db));

    app.post("/api/option-lists", async (request) => {
      const draft = accepted(parseUserListCreate(request.body));
      return refusingTitle(() => journal.record(changeLabel.added(copy.terms.list, draft.title), (tx) => userLists.create(tx, draft)));
    });

    app.patch<{ Params: ListParams }>("/api/option-lists/:slug", async (request) => {
      const list = await findUserList(request.params.slug, "renamed");
      const patch = accepted(parseUserListPatch(request.body));
      return refusingTitle(() => journal.record(changeLabel.listPatched(list, patch), (tx) => userLists.update(tx, list.id, patch)));
    });

    app.delete<{ Params: ListParams }>("/api/option-lists/:slug", async (request) => {
      const list = await findUserList(request.params.slug, "deleted");
      return journal.record(changeLabel.deleted(copy.terms.list, list.title), (tx) => userLists.remove(tx, list.id));
    });

    app.get<{ Params: ListParams }>("/api/option-lists/:slug", async (request) => (await find(request.params.slug)).list(db));

    app.post<{ Params: ListParams }>("/api/option-lists/:slug", async (request) => {
      const store = await find(request.params.slug);
      const name = accepted(parseOptionName(store.definition, request.body));
      return refusingName(store, optionNameTaken(store.definition, name), () =>
        journal.record(changeLabel.addedTo(name, listName(store.definition)), (tx) => store.add(tx, name)),
      );
    });

    app.put<{ Params: ListParams }>("/api/option-lists/:slug", async (request) => {
      const store = await find(request.params.slug);
      const save = accepted(parseOptionListSave(store.definition, request.body));
      const label = changeLabel.optionsSaved(store.definition, await store.list(db), save);
      return refusingName(store, copy.server.optionLists.changedError(named(listName(store.definition))), () =>
        journal.record(label, (tx) => store.save(tx, save)),
      );
    });

    app.get<{ Params: OptionParams }>("/api/option-lists/:slug/:id/usages", async (request) => {
      const store = await find(request.params.slug);
      if (!isUuid(request.params.id)) throw new Refusal(404, copy.server.optionLists.noOptionError);
      const usages: OptionUsages = { ...(await store.usages(db, request.params.id)), clearable: store.clearable() };
      return usages;
    });
  };
}
