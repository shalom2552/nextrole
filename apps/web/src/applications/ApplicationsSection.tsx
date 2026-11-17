import { applicationType, type EntityRecord, entityTitle, type FieldOfKind } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { RecordSection, RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntityList } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";

const stageField = applicationType.fields.find((field) => field.key === "stage") as FieldOfKind<"singleOption">;
const singular = applicationType.labels.singular.toLowerCase();

type ApplicationRelation = Extract<(typeof applicationType.fields)[number], { kind: "relation" }>["key"];

function useApplicationsOf(field: ApplicationRelation, id: string) {
  const list = useEntityList(applicationType);
  return { list, rows: list.data?.filter((record) => record.values[field] === id) };
}

interface ApplicationListProps extends ReturnType<typeof useApplicationsOf> {
  title: string;
  row: (record: EntityRecord) => ReactNode;
}

function ApplicationList({ list, rows, title, row }: ApplicationListProps) {
  return (
    <Loaded query={list} title={`Couldn't load ${title.toLowerCase()}`} inline loading={<Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}>
      {() => (rows && rows.length > 0 ? <ul className="flex flex-col">{rows.map(row)}</ul> : <RecordSectionEmpty>No {title.toLowerCase()} yet.</RecordSectionEmpty>)}
    </Loaded>
  );
}

function AddApplication({ label, field, id }: { label: string; field: ApplicationRelation; id: string }) {
  return <IconButton label={label} icon={PlusIcon} size="icon-sm" to={newPath(applicationType)} search={{ [field]: id }} />;
}

const roleOf = (record: EntityRecord) => (typeof record.values.role === "string" && record.values.role !== "" ? record.values.role : undefined);
const stageOf = (record: EntityRecord) => <OptionCell field={stageField} value={record.values.stage} />;

// An Organization's own Applications: rows by role, since the name would repeat the page.
export function ApplicationsSection({ id }: { id: string }) {
  const field = "organization";
  const applications = useApplicationsOf(field, id);
  const title = applicationType.labels.plural;
  return (
    // An empty card says so in words; a 0 beside them says it twice.
    <TitledCard title={title} level={2} count={applications.rows?.length || undefined} control={<AddApplication label={`Add ${singular}`} field={field} id={id} />}>
      <ApplicationList
        {...applications}
        title={title}
        row={(record) => (
          <LinkedRecordRow key={record.id} type={applicationType} id={record.id} title={roleOf(record) ?? entityTitle(applicationType, record)} avatar={false} trailing={stageOf(record)} />
        )}
      />
    </TitledCard>
  );
}

export function ReferredApplicationsSection({ field, id }: { field: Exclude<ApplicationRelation, "organization">; id: string }) {
  const applications = useApplicationsOf(field, id);
  const title = `Referred ${applicationType.labels.plural.toLowerCase()}`;
  return (
    <RecordSection title={title} control={<AddApplication label={`Add referred ${singular}`} field={field} id={id} />}>
      <ApplicationList
        {...applications}
        title={title}
        row={(record) => (
          <LinkedRecordRow key={record.id} type={applicationType} id={record.id} title={entityTitle(applicationType, record)} subtitle={roleOf(record)} trailing={stageOf(record)} />
        )}
      />
    </RecordSection>
  );
}
