import { type ClearedFollowUp, clearsFollowUp, type EntityRecord, type EntitySlug, type FollowUp, followUpField, loggedFollowUpTarget, parseLoggedFollowUp } from "@nextrole/shared";
import { and, asc, eq, inArray, max, ne } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import { compareKeys } from "../db/lock-order.js";
import { updateChangedMany } from "../db/update.js";
import { kindPart, type Row } from "../entities/kinds.js";
import { type EntityRegistration, recordLockOrder } from "../entities/registration.js";
import type { AfterCreate } from "../entities/routes.js";
import { accepted } from "../errors.js";
import type { JournalTx } from "../journal/journal.js";
import { happened, interactionColumns } from "./happened.js";

interface FollowUpsCleared {
  clearedFollowUps: ClearedFollowUp[];
}

export function followUpsOnLog(entities: readonly EntityRegistration[], interactions: EntityRegistration, now: () => Date): AfterCreate<FollowUp | null> {
  const { occurredAt: occurred } = interactionColumns(interactions);
  const threads = recordLockOrder(entities).flatMap((registration) => {
    const field = registration.type.fields.find((candidate) => candidate.key === followUpField.key);
    const relation = interactions.type.fields.find((candidate) => candidate.kind === "relation" && candidate.several && candidate.target === registration.type.slug);
    return field && relation ? [{ registration, field, link: interactions.relationLink(relation.key), key: relation.key }] : [];
  });

  async function run(tx: JournalTx, interaction: EntityRecord, followUp: FollowUp | null): Promise<FollowUpsCleared> {
    const at = now();
    const occurredAt = String(interaction.values.occurredAt);
    const clearedFollowUps: ClearedFollowUp[] = [];
    const target = followUp ? loggedFollowUpTarget(interaction.values) : null;
    const clears = clearsFollowUp(occurredAt, at, null);
    for (const { registration, field, link, key } of threads) {
      const { table, type } = registration;
      const set = target?.type === type.slug ? target.ids.toSorted(compareKeys) : [];
      if (set.length > 0) await updateChangedMany(tx, table, set, kindPart(field).write(field, followUp));
      if (!clears) continue;
      const ids = (interaction.values[key] as string[]).filter((id) => !set.includes(id)).toSorted(compareKeys);
      const rows = (await inBatches(ids, 1, (batch) => tx.select().from(table).where(inArray(table.id, batch)).orderBy(asc(table.id)).for("no key update"))) as Row[];
      const held = rows.flatMap((row) => {
        const followUp = kindPart(field).read(field, row) as FollowUp | null;
        return followUp ? [{ id: row.id as string, followUp }] : [];
      });
      if (held.length === 0) continue;
      const latest = await inBatches(
        held.map(({ id }) => id),
        1,
        (batch) =>
          tx
            .select({ id: link.targetId, at: max(occurred) })
            .from(link)
            .innerJoin(interactions.table, eq(interactions.table.id, link.recordId))
            .where(and(inArray(link.targetId, batch), ne(link.recordId, interaction.id), happened(occurred, at)))
            .groupBy(link.targetId),
      );
      const latestOf = new Map(latest.map((row) => [row.id as string, row.at as Date | null]));
      const clearing = held.filter(({ id }) => clearsFollowUp(occurredAt, at, latestOf.get(id)?.toISOString() ?? null));
      await updateChangedMany(
        tx,
        table,
        clearing.map(({ id }) => id),
        kindPart(field).write(field, null),
      );
      clearedFollowUps.push(...clearing.map(({ id, followUp: old }) => ({ type: type.slug as EntitySlug, id, followUp: old })));
    }
    return { clearedFollowUps };
  }

  return { takes: followUpField.key, parse: (sent) => accepted(parseLoggedFollowUp(sent)), run };
}
