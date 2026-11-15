import { type EntityRecord, type EntityType, entityTitle, type ResolvedEntityType } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Action } from "../components/Actions";
import { useMemo } from "react";
import { type DataTableColumn, DataTable } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";
import { useResolvedType } from "../custom-fields/api";
import { useEntityList } from "./api";
import { listedFields } from "./fields/kinds";
import { newLabel, newPath, recordPath } from "./paths";

const noRecords: readonly EntityRecord[] = [];

function entityColumns(type: ResolvedEntityType): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(type.fields.filter((field) => !field.custom || field.custom.showInTable));
  const isTitle = ({ field }: (typeof listed)[number]) => field.key === type.titleField;
  return [...listed.filter(isTitle), ...listed.filter((column) => !isTitle(column))].map(({ field, list: { Cell, minWidth } }) => ({
    id: field.key,
    header: field.label,
    minWidth,
    primary: field.key === type.titleField,
    fact: type.recordPage.facts.includes(field.key),
    cell: (record, plain) =>
      field.key === type.titleField ? entityTitle(type, record.values) : <Cell field={field} value={record.values[field.key]} plain={plain} related={record.related} />,
  }));
}

export function EntityListPage({ type: builtIn }: { type: EntityType }) {
  const type = useResolvedType(builtIn);
  const list = useEntityList(type);
  const columns = useMemo(() => entityColumns(type), [type]);
  const create: Action = { label: newLabel(type), icon: PlusIcon, primary: true, to: newPath(type) };
  const plural = type.labels.plural.toLowerCase();

  return (
    <Page title={type.labels.plural} layout="collection" actions={[create]}>
      <DataTable
        rows={list.data ?? noRecords}
        columns={columns}
        rowId={(record) => record.id}
        rowLink={(record) => recordPath(type, record.id)}
        loading={list.isPending}
        // A failed refetch keeps the rows already loaded on screen.
        error={list.isError && !list.data ? list.error.message : null}
        errorTitle={`Couldn't load ${plural}`}
        onRetry={() => void list.refetch()}
        empty={
          <EmptyState icon={create.icon} title={`No ${plural} yet`}>
            <Button size="sm" asChild>
              <Link to={create.to}>
                <create.icon />
                {create.label}
              </Link>
            </Button>
          </EmptyState>
        }
      />
    </Page>
  );
}
