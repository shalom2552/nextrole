import { applicationType, type EntityRecord, type EntityValues, entityTitle, type FieldOfKind, nameLead } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loaded } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntityList } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { newLabel, newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";

const stageField = applicationType.fields.find((field) => field.key === "stage") as FieldOfKind<"singleOption">;

const roleOf = (record: EntityRecord) => nameLead(applicationType, record.values);

export const ApplicationStage = ({ values }: { values: EntityValues }) => <OptionCell field={stageField} value={values.stage} />;

export function NewApplicationButton({ id }: { id: string }) {
  return (
    <Button asChild size="sm">
      <Link to={newPath(applicationType)} search={{ organization: id }}>
        <PlusIcon data-icon="inline-start" />
        {newLabel(applicationType)}
      </Link>
    </Button>
  );
}

// An Organization's own Applications, as rows by role, since the name would repeat the page. Its New application button
// sits in the page's header, so the card has no "+" of its own.
export function ApplicationsSection({ id }: { id: string }) {
  const list = useEntityList(applicationType);
  const rows = list.data?.filter((record) => record.values.organization === id);
  const title = applicationType.labels.plural;
  return (
    // An empty card says so in words; a 0 beside them says it twice.
    <TitledCard title={title} level={2} count={rows?.length || undefined} flush={(rows?.length ?? 0) > 0}>
      <Loaded query={list} title={`Couldn't load ${title.toLowerCase()}`} inline loading={<Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}>
        {() =>
          rows && rows.length > 0 ? (
            <ul className="flex flex-col">
              {rows.map((record) => (
                <LinkedRecordRow
                  key={record.id}
                  type={applicationType}
                  id={record.id}
                  title={roleOf(record) ?? entityTitle(applicationType, record)}
                  avatar={false}
                  trailing={<ApplicationStage values={record.values} />}
                  inCard
                />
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
