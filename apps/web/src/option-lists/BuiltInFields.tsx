import type { EntityType } from "@jobtracker/shared";
import { LockIcon } from "lucide-react";
import { useState } from "react";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { TitledCard } from "../components/TitledCard";
import { fieldKindLabels } from "./field-kind-labels";

export function BuiltInFields({ types }: { types: readonly EntityType[] }) {
  const [slug, setSlug] = useState(types[0]?.slug);
  const type = types.find((candidate) => candidate.slug === slug);
  if (!type) return null;

  return (
    <>
      <SegmentedTabs
        label="Record types"
        tabs={types.map((candidate) => ({ id: candidate.slug, label: candidate.labels.plural, count: candidate.fields.length }))}
        value={type.slug}
        onChange={setSlug}
      />
      <TitledCard
        key={type.slug}
        title={`${type.labels.singular} fields`}
        level={3}
        control={<LockIcon aria-hidden className="size-icon text-faint" />}
        flush
      >
        <ul>
          {type.fields.map((field) => (
            <li
              key={field.key}
              className="flex min-h-option-row items-center gap-icon-label border-b py-option-row-y pr-option-row-end pl-option-row-x last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate text-body">{field.label}</span>
              <span className="shrink-0 text-field-label text-muted-foreground">{fieldKindLabels[field.kind]}</span>
            </li>
          ))}
        </ul>
      </TitledCard>
    </>
  );
}
