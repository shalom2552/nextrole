import type { EntityType, EntityValues } from "@jobtracker/shared";
import { cn } from "@/lib/utils";
import type { Action } from "../components/Actions";
import { TitledCard } from "../components/TitledCard";
import { fieldGrid, wideField } from "./field-grid";
import { isEmptyValue } from "./fields/displays";
import { webKindPart } from "./fields/kinds";

// Every field of a record, read only: a label and its value, "Empty" when there is none.
export function EntityDetailsCard({ type, values, actions }: { type: EntityType; values: EntityValues; actions?: readonly Action[] }) {
  return (
    <TitledCard title="Details" level={2} actions={actions}>
      <dl className={cn("flex flex-col gap-fields", fieldGrid)}>
        {type.fields.map((field) => {
          const { Display, wide } = webKindPart(field);
          const value = values[field.key];
          return (
            <div key={field.key} className={cn("flex min-w-0 flex-col gap-label", wide && wideField)}>
              <dt className="text-field-label text-muted-foreground">{field.label}</dt>
              <dd className="min-w-0 text-body">
                {isEmptyValue(value) ? <span className="text-faint">Empty</span> : <Display field={field} value={value} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </TitledCard>
  );
}
