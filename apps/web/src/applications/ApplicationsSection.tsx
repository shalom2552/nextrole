import {
  applicationRoleField as roleField,
  applicationStageField as stageField,
  applicationType,
  type EntityRecord,
  type EntityValues,
  copy,
  type Option,
  optionListDefinition,
  organizationType,
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ChevronsDownIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CardFootRow } from "../components/CardRow";
import { Loaded } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useDependents } from "../entities/api";
import { OptionCell } from "../entities/fields/cells";
import { entityLooks } from "../entities/look";
import { useOptionList } from "../option-lists/api";
import { newLabel, newPath } from "../entities/paths";
import { LinkedRecordRow } from "../links/LinkedRecordRow";

const roleFieldList = optionListDefinition(roleField.list);
const firstShown = 10;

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

export function ApplicationsSection({ id }: { id: string }) {
  const list = useDependents(organizationType, id, applicationType);
  const roles = useOptionList(roleFieldList);
  const rows = list.data;
  const { labels } = applicationType;
  const [allFor, setAllFor] = useState<string | null>(null);
  const cut = allFor !== id && (rows?.length ?? 0) > firstShown;
  const listRef = useRef<HTMLUListElement>(null);
  const showAll = () => {
    flushSync(() => setAllFor(id));
    listRef.current?.children[firstShown]?.querySelector("a")?.focus({ preventScroll: true });
  };
  const loading = <Skeleton role="status" aria-label={copy.common.loadingLabel} className="h-loading-row w-full" />;
  return (
    <TitledCard title={labels.title.many} count={rows?.length || undefined} flush={(rows?.length ?? 0) > 0}>
      <Loaded query={list} title={copy.common.loadError(labels.title.many)} inline loading={loading}>
        {() =>
          rows && rows.length > 0 ? (
            <Loaded query={roles} title={copy.common.loadError(roleFieldList.labels.title.many)} inline loading={loading}>
              {(options) => (
                <>
                  <ul ref={listRef} className="flex flex-col">
                    {(cut ? rows.slice(0, firstShown) : rows).map((record) => (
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
                  {cut && <CardFootRow label={copy.records.applications.showAll(rows.length)} icon={<ChevronsDownIcon />} onClick={showAll} className="border-t" />}
                </>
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
