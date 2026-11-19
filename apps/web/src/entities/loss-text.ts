import { countText, type EntityReferences, entityTypeOf, usageText } from "@nextrole/shared";

const and = new Intl.ListFormat("en-US", { type: "conjunction" });

export function lossText({ removedFrom, deleted }: EntityReferences, count = 1): string | null {
  const one = count === 1;
  const going = deleted
    .filter(({ count }) => count > 0)
    .map(({ type, count }) => {
      const labels = entityTypeOf(type)?.labels ?? { singular: "record", plural: "records" };
      // "Its application", not "Its 1 application".
      return one && count === 1 ? labels.singular.toLowerCase() : countText(count, labels);
    });
  const sentences = [
    going.length > 0 && `${one ? "Its" : "Their"} ${and.format(going)} will be deleted too.`,
    // For several records the api counts a record linked to two of them twice, so no number is given.
    removedFrom > 0 && (one ? `It will also be removed from ${usageText(removedFrom)}.` : "They will also be removed from the records that link to them."),
  ];
  return sentences.filter(Boolean).join(" ") || null;
}
