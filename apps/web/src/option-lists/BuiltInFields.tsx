import type { EntityType } from "@jobtracker/shared";
import { LockIcon } from "lucide-react";
import { TitledCard } from "../components/TitledCard";
import { fieldKindLabels } from "./field-kind-labels";

export function BuiltInFields({ types }: { types: readonly EntityType[] }) {
  return (
    <>
      {types.map((type) => (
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
      ))}
    </>
  );
}
