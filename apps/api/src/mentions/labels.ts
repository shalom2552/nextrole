import { type EntitySlug, isUuid, linkableTypeOf, mentionTargets, type RichTextDoc, withMentionLabels } from "@nextrole/shared";
import type { Relations } from "../entities/relations.js";
import type { JournalReader } from "../journal/journal.js";

export async function currentMentions(db: JournalReader, relations: Relations, docs: readonly RichTextDoc[]): Promise<(doc: RichTextDoc) => RichTextDoc> {
  const targets = docs.flatMap(mentionTargets).filter((target) => linkableTypeOf(target.type) && isUuid(target.id));
  const labels = new Map<string, string>();
  for (const slug of new Set(targets.map((target) => target.type))) {
    const ids = targets.filter((target) => target.type === slug).map((target) => target.id);
    for (const [id, record] of await relations.related(db, slug as EntitySlug, ids)) labels.set(id, record.oneLine);
  }
  return (doc) => withMentionLabels(doc, (id) => labels.get(id));
}
