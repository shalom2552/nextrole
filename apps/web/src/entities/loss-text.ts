import { copy, count as countOf, type EntityReferences, entityTypeOf } from "@nextrole/shared";

export function lossText({ removedFrom, deleted }: EntityReferences, count = 1): string | null {
  const one = count === 1;
  const going = deleted
    .filter(({ count }) => count > 0)
    .map(({ type, count }) => {
      const labels = entityTypeOf(type)?.labels ?? copy.terms.record;
      // "Its application", not "Its 1 application".
      return one && count === 1 ? labels.sentence.one : countOf(count, labels.sentence);
    });
  const sentences = [
    going.length > 0 && copy.records.delete.deletedToo(one, going),
    // For several records the api counts a record linked to two of them twice, so no number is given.
    removedFrom > 0 && (one ? copy.records.delete.removedFromOne(removedFrom) : copy.records.delete.removedFromMany),
  ];
  return sentences.filter(Boolean).join(" ") || null;
}
