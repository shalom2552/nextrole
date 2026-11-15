import {
  isUuid,
  listTitleTaken,
  parseOptionListSave,
  parseOptionName,
  parseUserListCreate,
  parseUserListPatch,
} from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import type { Journal } from "../journal/journal.js";
import { OptionListRefusal, type OptionListStore } from "./store.js";
import type { UserListStore } from "./user-lists.js";

interface ListParams {
  slug: string;
}

interface OptionParams extends ListParams {
  id: string;
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? "An" : "A");

export function optionListRoutes(db: Db, stores: readonly OptionListStore[], userLists: UserListStore, journal: Journal) {
  const bySlug = new Map(stores.map((store) => [store.definition.slug, store]));

  // A built-in list by slug, else a user list by id.
  async function find(slug: string, reply: FastifyReply): Promise<OptionListStore | undefined> {
    const list = bySlug.get(slug) ?? (isUuid(slug) ? await userLists.get(db, slug).then((found) => found && userLists.options(found)) : undefined);
    if (!list) reply.code(404).send({ message: `There is no list ${slug}.` });
    return list;
  }

  // Only a user list can be renamed or deleted; a built-in one keeps its options editable.
  async function findUserList(slug: string, reply: FastifyReply, verb: "renamed" | "deleted") {
    if (bySlug.has(slug)) {
      reply.code(409).send({ message: `Built-in lists can’t be ${verb}.` });
      return undefined;
    }
    const list = isUuid(slug) ? await userLists.get(db, slug) : undefined;
    if (!list) reply.code(404).send({ message: `There is no list ${slug}.` });
    return list;
  }

  async function refusing<T>(reply: FastifyReply, write: () => Promise<T>, uniqueMessage: string) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof OptionListRefusal) return reply.code(error.status).send({ message: error.message });
      if (pgErrorCode(error) === pgErrors.uniqueViolation) return reply.code(409).send({ message: uniqueMessage });
      throw error;
    }
  }

  // A save that deletes is named by what it deletes, so its toast says what Undo brings back.
  async function saveLabel(store: OptionListStore, deleted: readonly string[]): Promise<string> {
    const { definition } = store;
    if (deleted.length > 1) return `Deleted ${deleted.length} ${definition.labels.plural.toLowerCase()}`;
    const name = deleted[0] && (await store.list(db)).find((option) => option.id === deleted[0])?.name;
    return name ? `Deleted “${name}”` : `Edited ${definition.title}`;
  }

  return async (app: FastifyInstance) => {
    // The user's own lists; built-in lists come from the registry.
    app.get("/api/option-lists", async () => userLists.all(db));

    app.post("/api/option-lists", async (request, reply) => {
      const draft = parseUserListCreate(request.body);
      if (!draft.ok) return reply.code(400).send({ message: draft.message });
      return refusing(reply, () => journal.record(`Added list “${draft.value.title}”`, (tx) => userLists.create(tx, draft.value)), listTitleTaken);
    });

    app.patch<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const list = await findUserList(request.params.slug, reply, "renamed");
      if (!list) return reply;
      const patch = parseUserListPatch(request.body);
      if (!patch.ok) return reply.code(400).send({ message: patch.message });
      return refusing(
        reply,
        () => journal.record(`Edited list “${patch.value.title ?? list.title}”`, (tx) => userLists.update(tx, list.id, patch.value)),
        listTitleTaken,
      );
    });

    app.delete<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const list = await findUserList(request.params.slug, reply, "deleted");
      if (!list) return reply;
      return refusing(reply, () => journal.record(`Deleted list “${list.title}”`, (tx) => userLists.remove(tx, list.id)), listTitleTaken);
    });

    app.get<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = await find(request.params.slug, reply);
      return store ? store.list(db) : reply;
    });

    app.post<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = await find(request.params.slug, reply);
      if (!store) return reply;
      const { labels } = store.definition;
      const name = parseOptionName(store.definition, request.body);
      if (!name.ok) return reply.code(400).send({ message: name.message });
      const singular = labels.singular.toLowerCase();
      return refusing(
        reply,
        () => journal.record(`Added “${name.value}”`, (tx) => store.add(tx, name.value)),
        `${article(singular)} ${singular} named “${name.value}” exists.`,
      );
    });

    app.put<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = await find(request.params.slug, reply);
      if (!store) return reply;
      const save = parseOptionListSave(store.definition, request.body);
      if (!save.ok) return reply.code(400).send({ message: save.message });
      const label = await saveLabel(store, save.value.deleted);
      return refusing(
        reply,
        () => journal.record(label, (tx) => store.save(tx, save.value)),
        `${store.definition.title} changed since it was loaded. Reload and try again.`,
      );
    });

    app.get<{ Params: OptionParams }>("/api/option-lists/:slug/:id/usages", async (request, reply) => {
      const store = await find(request.params.slug, reply);
      if (!store) return reply;
      if (!isUuid(request.params.id)) return reply.code(404).send({ message: "There is no such option." });
      return { count: await store.usages(db, request.params.id), clearable: store.clearable() };
    });
  };
}
