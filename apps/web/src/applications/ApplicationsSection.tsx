import {
  applicationRoleField as roleField,
  applicationStageField as stageField,
  applicationType,
  type EntityRecord,
  type EntityValues,
  copy,
  type Option,
  optionListDefinition,
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loaded } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useEntityList } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { entityLooks } from "../entities/look";
import { useOptionList } from "../option-lists/api";
import { newLabel, newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";

const roleFieldList = optionListDefinition(roleField.list);

const roleOf = (roles: readonly Option[], record: EntityRecord) => roles.find((role) => role.id === record.values[roleField.key])?.name ?? "";

export const ApplicationStage = ({ values }: { values: EntityValues }) => <OptionCell field={stageField} value={values.stage} />;

export function NewApplicationButton({ id }: { id: string }) {
  return (
    <Button asChild>
      <Link to={newPath(applicationType)} search={{ organization: id }}>
        <PlusIcon data-icon="inline-start" />
        {newLabel(applicationType)}
      </Link>
    </Button>
  );
}

// An Organization's own Applications, as rows by role, since the name would repeat the page; one with none says so. Its New application button
// sits in the page's header, so the card has no "+" of its own.
export function ApplicationsSection({ id }: { id: string }) {
  const list = useEntityList(applicationType);
  const roles = useOptionList(roleFieldList);
  const rows = list.data?.filter((record) => record.values.organization === id);
  const { labels } = applicationType;
  const loading = <Skeleton role="status" aria-label={copy.common.loadingLabel} className="h-loading-row w-full" />;
  return (
    // An empty card says so in words; a 0 beside them says it twice.
    <TitledCard title={labels.title.many} count={rows?.length || undefined} flush={(rows?.length ?? 0) > 0}>
      <Loaded query={list} title={copy.common.loadError(labels.sentence.many)} inline loading={loading}>
        {() =>
          rows && rows.length > 0 ? (
            // A row is named by its Role, so the rows wait for the Roles list rather than read "No role" meanwhile.
            <Loaded query={roles} title={copy.common.loadError(roleFieldList.labels.sentence.many)} inline loading={loading}>
              {(options) => (
                <ul className="flex flex-col">
                  {rows.map((record) => (
                    <LinkedRecordRow
                      key={record.id}
                      type={applicationType}
                      id={record.id}
                      title={roleOf(options, record)}
                      emptyTitle={entityLooks.applications.noValue?.[roleField.key]}
                      avatar={false}
                      trailing={<ApplicationStage values={record.values} />}
                      inCard
                    />
                  ))}
                </ul>
              )}
            </Loaded>
          ) : (
            <RecordSectionEmpty>{copy.records.applications.empty}</RecordSectionEmpty>
          )
        }
      </Loaded>
    </TitledCard>
  );
}
