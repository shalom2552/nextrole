import {
  applicationType,
  changeLabel,
  isUuid,
  type LinkOf,
  type LinkSide,
  linkIdKey,
  linkRoleWord,
  linkSideNames,
  parseEntityValues,
  parseLinkEdit,
  parseNewLink,
  quote,
} from "@nextrole/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { foreignKeyName } from "../db/errors.js";
import { type EntityStore, noSuchRecord } from "../entities/store.js";
import { refusingViolations } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { queryOf } from "../query.js";
import { type LinkStore, linkGone } from "./store.js";
import { linkSideColumn, linkUniqueName } from "./table.js";

interface LinkParams {
  id: string;
}

const recordGone = "A record was deleted since this page was loaded. Reload and try again.";

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

type Titles = readonly [string, string];

export function linkRoutes(db: Db, store: LinkStore, journal: Journal) {
  const { link, table, sides } = store;
  const sideNames = linkSideNames(link);
  const url = `/api/links/${link.slug}`;
  const sideKeys = sideNames.map((side) => foreignKeyName(table, linkSideColumn(table, side)));
  const roleWord = linkRoleWord(link);

  const sideStore = (side: string) => sides[side] as EntityStore;

  // An Organization can have several Applications, so one is named by its role first: "Engineer, Acme".
  const titleOf = async (side: string, id: string) => {
    const store = sideStore(side);
    const title = (await store.titles(db, [id])).get(id);
    if (title === undefined || store.type.slug !== applicationType.slug) return title;
    const role = (await store.get(db, id))?.values.role;
    return typeof role === "string" && role !== "" ? `${role}, ${title}` : title;
  };

  async function titlesOf(found: LinkOf): Promise<Titles | undefined> {
    const titles = await Promise.all(sideNames.map((side) => titleOf(side, found[linkIdKey(side)] as string)));
    return titles.every((title) => title !== undefined) ? (titles as unknown as Titles) : undefined;
  }

  async function findLink(id: string, reply: FastifyReply) {
    const found = isUuid(id) ? await store.get(db, id) : undefined;
    const titles = found && (await titlesOf(found));
    if (!found || !titles) {
      reply.code(404).send({ message: linkGone });
      return undefined;
    }
    return { found, titles };
  }

  async function sideTitle(side: string, given: LinkSide): Promise<string | undefined> {
    return "name" in given ? given.name : titleOf(side, given.id);
  }

  async function sideId(tx: JournalTx, side: string, given: LinkSide): Promise<string> {
    if ("id" in given) return given.id;
    const created = sideStore(side);
    const values = parseEntityValues(created.type, { [created.type.titleField]: given.name }, "create");
    if (!values.ok) throw new Error(`${created.type.slug} refused a new record by name: ${values.message}`);
    return (await created.create(tx, values.value)).id;
  }

  // A record the link points at was deleted since the page loaded, or the two are linked already.
  function refusingStale<T>([first, second]: Titles, write: () => Promise<T>) {
    return refusingViolations(
      {
        ...Object.fromEntries(sideKeys.map((key) => [key, recordGone])),
        [linkUniqueName(table)]: `${quote(first)} is already linked to ${quote(second)}.`,
      },
      write,
    );
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: Record<string, string | undefined> }>(url, { schema: queryOf(...sideNames) }, async (request, reply) => {
      const named = sideNames.filter((side) => request.query[side] !== undefined);
      const [side] = named;
      if (named.length !== 1 || !side) {
        return reply.code(400).send({ message: `Name either ${sideNames.map((name) => `${article(name)} ${name}`).join(" or ")}.` });
      }
      const id = request.query[side] as string;
      const record = isUuid(id) ? await sideStore(side).get(db, id) : undefined;
      if (!record) return reply.code(404).send({ message: noSuchRecord(sideStore(side).type) });
      return store.list(db, side, record.id);
    });

    app.post(url, async (request, reply) => {
      const parsed = parseNewLink(link, request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message });
      const { roleId } = parsed.value;
      const given = sideNames.map((side) => parsed.value[side] as LinkSide);
      const titles = await Promise.all(sideNames.map((side, index) => sideTitle(side, given[index] as LinkSide)));
      if (titles.some((title) => title === undefined)) return reply.code(409).send({ message: recordGone });
      const [first, second] = titles as [string, string];
      return refusingStale([first, second], () =>
        journal.record(changeLabel.linked(first, second), async (tx) => {
          const ids: Record<string, string> = {};
          for (const [index, side] of sideNames.entries()) ids[linkIdKey(side)] = await sideId(tx, side, given[index] as LinkSide);
          return store.create(tx, ids, { roleId });
        }),
      );
    });

    app.patch<{ Params: LinkParams }>(`${url}/:id`, async (request, reply) => {
      const found = await findLink(request.params.id, reply);
      if (!found) return reply;
      const parsed = parseLinkEdit(link, request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message });
      const [first, second] = found.titles;
      const label = changeLabel.linkChanged(roleWord, first, second);
      return refusingStale(found.titles, () => journal.record(label, (tx) => store.update(tx, found.found.id, parsed.value)));
    });

    app.delete<{ Params: LinkParams }>(`${url}/:id`, async (request, reply) => {
      const found = await findLink(request.params.id, reply);
      if (!found) return reply;
      const [first, second] = found.titles;
      const label = changeLabel.unlinked(first, second);
      return refusingStale(found.titles, () => journal.record(label, (tx) => store.remove(tx, found.found.id)));
    });
  };
}
