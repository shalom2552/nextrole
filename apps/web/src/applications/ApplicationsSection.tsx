import { applicationType, type EntityRecord, entityTitle, type FieldOfKind } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntityList } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";

const stageField = applicationType.fields.find((field) => field.key === "stage") as FieldOfKind<"singleOption">;

type ApplicationRelation = Extract<(typeof applicationType.fields)[number], { kind: "relation" }>["key"];

interface ApplicationsSectionProps {
  field: ApplicationRelation;
  id: string;
}

export function ApplicationsSection({ field, id }: ApplicationsSectionProps) {
  const list = useEntityList(applicationType);
  const rows = list.data?.filter((record) => record.values[field] === id);
  const title = applicationType.labels.plural;

  return (
    <TitledCard
      title={title}
      level={2}
      // An empty card says so in words; a 0 beside them says it twice.
      count={rows?.length || undefined}
      control={<IconButton label={`Add ${applicationType.labels.singular.toLowerCase()}`} icon={PlusIcon} size="icon-sm" to={newPath(applicationType)} search={{ [field]: id }} />}
    >
      <Loaded query={list} title={`Couldn't load ${title.toLowerCase()}`} inline loading={<Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}>
        {() =>
          rows && rows.length > 0 ? (
            <ul className="flex flex-col">
              {rows.map((record) => (
                <ApplicationRow key={record.id} record={record} />
              ))}
            </ul>
          ) : (
            <RecordSectionEmpty>No {title.toLowerCase()} yet.</RecordSectionEmpty>
          )
        }
      </Loaded>
    </TitledCard>
  );
}

function ApplicationRow({ record }: { record: EntityRecord }) {
  const role = record.values.role;
  const name = typeof role === "string" && role !== "" ? role : entityTitle(applicationType, record);
  return (
    <LinkedRecordRow
      type={applicationType}
      id={record.id}
      title={name}
      avatar={false}
      trailing={<OptionCell field={stageField} value={record.values.stage} />}
    />
  );
}
