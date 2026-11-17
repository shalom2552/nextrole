import { applicationType, type EntityRecord, entityTitle, type FieldOfKind } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { RecordSection, RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntityList } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { newLabel, newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { applicationOrigin } from "./origin";

const optionField = (key: string) => applicationType.fields.find((field) => field.key === key) as FieldOfKind<"singleOption">;
const stageField = optionField("stage");
const sourceField = optionField("source");
const singular = applicationType.labels.singular.toLowerCase();

type ApplicationRelation = Extract<(typeof applicationType.fields)[number], { kind: "relation" }>["key"];

function useApplicationsOf(field: ApplicationRelation, id: string) {
  const list = useEntityList(applicationType);
  return { list, rows: list.data?.filter((record) => record.values[field] === id) };
}

interface ApplicationListProps extends ReturnType<typeof useApplicationsOf> {
  title: string;
  row: (record: EntityRecord) => ReactNode;
  // A card says it is empty in words; a panel section shows its title and "+" alone.
  empty?: boolean;
}

function ApplicationList({ list, rows, title, row, empty = false }: ApplicationListProps) {
  return (
    <Loaded query={list} title={`Couldn't load ${title.toLowerCase()}`} inline loading={<Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}>
      {() => (rows && rows.length > 0 ? <ul className="flex flex-col">{rows.map(row)}</ul> : empty ? <RecordSectionEmpty>No {title.toLowerCase()} yet.</RecordSectionEmpty> : null)}
    </Loaded>
  );
}

const roleOf = (record: EntityRecord) => (typeof record.values.role === "string" && record.values.role !== "" ? record.values.role : undefined);
const stageOf = (record: EntityRecord) => <OptionCell field={stageField} value={record.values.stage} />;

// A Contact's Application rows come from link rows with no Stage, so it is read from the Applications list the other sections use.
export function ApplicationStage({ id }: { id: string }) {
  const record = useEntityList(applicationType).data?.find((candidate) => candidate.id === id);
  return record ? stageOf(record) : null;
}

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

// An Organization's own Applications: rows by role, since the name would repeat the page, then where each came from,
// as the design's card shows. Its New application button sits in the page's header, so the card has no "+" of its own.
export function ApplicationsSection({ id }: { id: string }) {
  const applications = useApplicationsOf("organization", id);
  const sources = useOptionList(useListDefinition(sourceField.list)).data;
  const title = applicationType.labels.plural;
  return (
    // An empty card says so in words; a 0 beside them says it twice.
    <TitledCard title={title} level={2} count={applications.rows?.length || undefined} flush={(applications.rows?.length ?? 0) > 0}>
      <ApplicationList
        {...applications}
        title={title}
        empty
        row={(record) => (
          <LinkedRecordRow
            key={record.id}
            type={applicationType}
            id={record.id}
            title={roleOf(record) ?? entityTitle(applicationType, record)}
            subtitle={applicationOrigin(record, sources)}
            avatar={false}
            trailing={stageOf(record)}
            inCard
          />
        )}
      />
    </TitledCard>
  );
}

export function ReferredApplicationsSection({ field, id }: { field: Exclude<ApplicationRelation, "organization">; id: string }) {
  const applications = useApplicationsOf(field, id);
  const title = `Referred ${applicationType.labels.plural.toLowerCase()}`;
  return (
    <RecordSection
      title={title}
      control={<IconButton label={`Add referred ${singular}`} icon={PlusIcon} size="icon-sm" to={newPath(applicationType)} search={{ [field]: id }} />}
    >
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
