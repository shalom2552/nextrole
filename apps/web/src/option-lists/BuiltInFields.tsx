import type { FieldDefinition } from "@jobtracker/shared";
import { LockIcon } from "lucide-react";
import { TitledCard } from "../components/TitledCard";
import { fieldKindLabels } from "./field-kind-labels";

export function BuiltInFields({ fields }: { fields: readonly FieldDefinition[] }) {
  return (
    <TitledCard title="Built-in fields" hint="Can't be edited." level={3} flush>
      <ul>
        {fields.map((field) => (
          <li
            key={field.key}
            className="flex min-h-option-row items-center gap-icon-label border-b py-option-row-y pr-option-row-end pl-option-row-x last:border-b-0"
          >
            <LockIcon aria-hidden className="size-icon shrink-0 text-faint" />
            <span className="min-w-0 flex-1 truncate text-body">{field.label}</span>
            <span className="shrink-0 text-field-label text-muted-foreground">{fieldKindLabels[field.kind]}</span>
          </li>
        ))}
      </ul>
    </TitledCard>
  );
}
