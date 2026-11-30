import {
  changeLabel,
  copy,
  isUuid,
  type LinkOf,
  type LinkSide,
  linkIdKey,
  linkSideNames,
  parseEntityValues,
  parseLinkEdit,
  parseNewLink,
} from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { foreignKeyName } from "../db/errors.js";
import { requireRecord } from "../entities/record-route.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { Refusal, refusingViolations, accepted } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { queryOf } from "../query.js";
import { type LinkStore, linkGone } from "./store.js";
import { linkSideColumn, linkUniqueName } from "./table.js";

interface LinkParams {
  id: string;
}

const recordGone = copy.server.links.recordGoneError;

type Titles = readonly [string, string];

export function linkRoutes(db: Db, store: LinkStore, registrations: readonly EntityRegistration[], journal: Journal) {
  const { link, table, sides } = store;
  const sideNames = linkSideNames(link);
  const url = `/api/links/${link.slug}`;
  const sideKeys = sideNames.map((side) => foreignKeyName(table, linkSideColumn(table, side)));

  const sideStore = (side: string) => sides[side] as EntityStore;

  const titleOf = async (side: string, id: string) => {
    const store = sideStore(side);
    const record = await store.get(db, id);
    return record && store.oneLine(db, record);
  };

  async function titlesOf(found: LinkOf): Promise<Titles | undefined> {
    const titles = await Promise.all(sideNames.map((side) => titleOf(side, found[linkIdKey(side)] as string)));
    return titles.every((title) => title !== undefined) ? (titles as unknown as Titles) : undefined;
  }

  async function findLink(id: string) {
    const found = isUuid(id) ? await store.get(db, id) : undefined;
    const titles = found && (await titlesOf(found));
    if (!found || !titles) throw new Refusal(404, linkGone);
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

  function refusingStale<T>(write: () => Promise<T>) {
    return refusingViolations(
      {
        ...Object.fromEntries(sideKeys.map((key) => [key, recordGone])),
        [linkUniqueName(table)]: copy.server.links.alreadyLinkedError,
      },
      write,
    );
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: Record<string, string | undefined> }>(url, { schema: queryOf(...sideNames) }, async (request) => {
      const named = sideNames.filter((side) => request.query[side] !== undefined);
      const [side] = named;
      if (named.length !== 1 || !side) throw new Refusal(400, copy.server.links.oneSideError(sideNames));
      const id = await requireRecord(db, registrationOf(registrations, sideStore(side).type.slug), request.query[side] as string);
      return store.list(db, side, id);
    });

    app.post(url, async (request) => {
      const parsed = accepted(parseNewLink(link, request.body));
      const { roleId } = parsed;
      const given = sideNames.map((side) => parsed[side] as LinkSide);
      const titles = await Promise.all(sideNames.map((side, index) => sideTitle(side, given[index] as LinkSide)));
      if (titles.some((title) => title === undefined)) throw new Refusal(409, recordGone);
      const [first, second] = titles as [string, string];
      return refusingStale(() =>
        journal.record(changeLabel.linked(first, second), async (tx) => {
          const ids: Record<string, string> = {};
          for (const [index, side] of sideNames.entries()) ids[linkIdKey(side)] = await sideId(tx, side, given[index] as LinkSide);
          return store.create(tx, ids, { roleId });
        }),
      );
    });

    app.patch<{ Params: LinkParams }>(`${url}/:id`, async (request) => {
      const found = await findLink(request.params.id);
      const patch = accepted(parseLinkEdit(link, request.body));
      const [first, second] = found.titles;
      const label = changeLabel.linkChanged(link.roleList.labels, first, second);
      return refusingStale(() => journal.record(label, (tx) => store.update(tx, found.found.id, patch)));
    });

    app.delete<{ Params: LinkParams }>(`${url}/:id`, async (request) => {
      const found = await findLink(request.params.id);
      const [first, second] = found.titles;
      const label = changeLabel.unlinked(first, second);
      return refusingStale(() => journal.record(label, (tx) => store.remove(tx, found.found.id)));
    });
  };
}
