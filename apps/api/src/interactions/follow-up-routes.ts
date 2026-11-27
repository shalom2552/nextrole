import { changeLabel, type EntitySlug, followUpField, followUpsPath, type FollowUpWritten, parseFollowUpsSet, type RecordRef, recordKey, subjectName, type WaitingSubjectType } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import { type EntityRegistration, recordLockOrder, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import type { Journal, JournalTx } from "../journal/journal.js";

export function followUpRoutes(stores: readonly EntityStore[], registrations: readonly EntityRegistration[], journal: Journal) {
  const inLockOrder = recordLockOrder(registrations).map(({ type }) => registrationOf(stores, type.slug));

  async function label(tx: JournalTx, sent: readonly RecordRef[], written: readonly FollowUpWritten[], cleared: boolean) {
    const names = new Map<string, string>();
    for (const store of inLockOrder) {
      const type = store.type.slug as WaitingSubjectType;
      const ids = written.flatMap(({ type: slug, record }) => (slug === type ? [record.id] : []));
      if (ids.length === 0) continue;
      for (const [id, record] of await store.related(tx, ids)) names.set(recordKey({ type, id }), subjectName(type, record));
    }
    return changeLabel.followUpsSet(
      sent.flatMap((ref) => names.get(recordKey(ref)) ?? []),
      cleared,
    );
  }

  return async (app: FastifyInstance) => {
    app.patch(followUpsPath, async (request, reply) => {
      const parsed = parseFollowUpsSet(request.body);
      if (!parsed.ok) return reply.code(400).send("errors" in parsed ? { message: parsed.message, errors: parsed.errors } : { message: parsed.message });
      const { records, followUp } = parsed.value;
      return journal.record(
        (tx, written: FollowUpWritten[]) => label(tx, records, written, followUp === null),
        async (tx) => {
          const written: FollowUpWritten[] = [];
          for (const store of inLockOrder) {
            const ids = records.filter(({ type }) => type === store.type.slug).map(({ id }) => id);
            if (ids.length === 0) continue;
            for (const record of await store.updateMany(tx, ids, { [followUpField.key]: followUp })) written.push({ type: store.type.slug as EntitySlug, record });
          }
          return written;
        },
      );
    });
  };
}
