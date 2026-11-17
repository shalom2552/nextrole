import type { EntityRecord, Option } from "@nextrole/shared";

// Where an Application came from, as the design's rows show it: "Referral · Marco Bianchi". A list leaves out the
// parts whose column it hides.
export function applicationOrigin(record: EntityRecord, sources: readonly Option[] | undefined, shown: (key: string) => boolean = () => true): string | undefined {
  const source = shown("source") ? sources?.find((option) => option.id === record.values.source)?.name : undefined;
  const referrer = shown("referrer") && typeof record.values.referrer === "string" ? record.related?.[record.values.referrer]?.title : undefined;
  return [source, referrer].filter(Boolean).join(" · ") || undefined;
}
