import {
  type ContactOrganizationLink,
  isUuid,
  type LinkSide,
  type LinkSideName,
  parseEntityValues,
  parseLinkCreate,
  parseLinkPatch,
} from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../../db/database.js";
import { foreignKeyName } from "../../db/errors.js";
import { refusingViolations } from "../../errors.js";
import type { Journal, JournalTx } from "../../journal/journal.js";
import { queryOf } from "../../query.js";
import { noSuchRecord } from "../../entities/store.js";
import { type ContactOrganizationLinkStore, linkGone } from "./store.js";
import { contactOrganizationLinks, linkUnique } from "./table.js";

interface ListQuery {
  contact?: string;
  organization?: string;
}

interface LinkParams {
  id: string;
}

const url = "/api/links/contact-organizations";
const recordGone = "A record was deleted since this page was loaded. Reload and try again.";
const sideKeys = [contactOrganizationLinks.contactId, contactOrganizationLinks.organizationId].map((column) =>
  foreignKeyName(contactOrganizationLinks, column),
);

type Titles = Record<LinkSideName, string>;

export function contactOrganizationLinkRoutes(db: Db, store: ContactOrganizationLinkStore, journal: Journal) {
  const { sides } = store;

  function quoted(side: LinkSideName, title: string) {
    return `${sides[side].type.labels.singular} “${title}”`;
  }

  const titleOf = async (side: LinkSideName, id: string) => (await sides[side].titles(db, [id])).get(id);

  async function titlesOf(link: ContactOrganizationLink): Promise<Titles | undefined> {
    const [contact, organization] = await Promise.all([titleOf("contact", link.contactId), titleOf("organization", link.organizationId)]);
    return contact !== undefined && organization !== undefined ? { contact, organization } : undefined;
  }

  async function findLink(id: string, reply: FastifyReply) {
    const link = isUuid(id) ? await store.get(db, id) : undefined;
    const titles = link && (await titlesOf(link));
    if (!link || !titles) {
      reply.code(404).send({ message: linkGone });
      return undefined;
    }
    return { link, titles };
  }

  async function sideTitle(side: LinkSideName, given: LinkSide): Promise<string | undefined> {
    return "name" in given ? given.name : titleOf(side, given.id);
  }

  async function sideId(tx: JournalTx, side: LinkSideName, given: LinkSide): Promise<string> {
    if ("id" in given) return given.id;
    const { type } = sides[side];
    const values = parseEntityValues(type, { [type.titleField]: given.name }, "create");
    if (!values.ok) throw new Error(`${type.slug} refused a new record by name: ${values.message}`);
    return (await sides[side].create(tx, values.value)).id;
  }

  // A record the link points at was deleted since the page loaded, or the two are linked already.
  function refusingStale<T>(titles: Titles, write: () => Promise<T>) {
    return refusingViolations(
      {
        ...Object.fromEntries(sideKeys.map((key) => [key, recordGone])),
        [linkUnique]: `${quoted("contact", titles.contact)} is already linked to ${quoted("organization", titles.organization)}.`,
      },
      write,
    );
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: ListQuery }>(url, { schema: queryOf("contact", "organization") }, async (request, reply) => {
      const named = (["contact", "organization"] as const).filter((side) => request.query[side] !== undefined);
      const [side] = named;
      if (named.length !== 1 || !side) return reply.code(400).send({ message: "Name either a contact or an organization." });
      const id = request.query[side] as string;
      const record = isUuid(id) ? await sides[side].get(db, id) : undefined;
      if (!record) return reply.code(404).send({ message: noSuchRecord(sides[side].type) });
      return store.list(db, side, record.id);
    });

    app.post(url, async (request, reply) => {
      const parsed = parseLinkCreate(request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message });
      const { contact, organization, ...fields } = parsed.value;
      const [contactTitle, organizationTitle] = await Promise.all([sideTitle("contact", contact), sideTitle("organization", organization)]);
      if (contactTitle === undefined || organizationTitle === undefined) return reply.code(409).send({ message: recordGone });
      const titles = { contact: contactTitle, organization: organizationTitle };
      const label = `Linked ${quoted("contact", titles.contact)} to ${quoted("organization", titles.organization)}`;
      return refusingStale(titles, () =>
        journal.record(label, async (tx) =>
          store.create(tx, { contactId: await sideId(tx, "contact", contact), organizationId: await sideId(tx, "organization", organization), ...fields }),
        ),
      );
    });

    app.patch<{ Params: LinkParams }>(`${url}/:id`, async (request, reply) => {
      const found = await findLink(request.params.id, reply);
      if (!found) return reply;
      const parsed = parseLinkPatch(request.body);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message });
      const { link, titles } = found;
      const label = `Edited link of ${quoted("contact", titles.contact)} to ${quoted("organization", titles.organization)}`;
      return refusingStale(titles, () => journal.record(label, (tx) => store.update(tx, link.id, parsed.value)));
    });

    app.delete<{ Params: LinkParams }>(`${url}/:id`, async (request, reply) => {
      const found = await findLink(request.params.id, reply);
      if (!found) return reply;
      const { link, titles } = found;
      const label = `Unlinked ${quoted("contact", titles.contact)} from ${quoted("organization", titles.organization)}`;
      return refusingStale(titles, () => journal.record(label, (tx) => store.remove(tx, link.id)));
    });
  };
}
