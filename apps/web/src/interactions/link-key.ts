import { interactionType } from "@nextrole/shared";

export function interactionLinkKey(slug: string): string | undefined {
  return interactionType.fields.find((candidate) => candidate.kind === "relation" && candidate.several && candidate.target === slug)?.key;
}
