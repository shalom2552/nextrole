import { type EntityRecord, type EntityType, entityTitle } from "@jobtracker/shared";
import { PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { type DataTableColumn, DataTable } from "../components/DataTable";
import { Page } from "../components/Page";
import { useEntityList } from "./api";
import { CreateEntityDialog } from "./CreateEntityDialog";
import { listedFields } from "./fields/kinds";
import { recordPath, newLabel } from "./paths";

const noRecords: readonly EntityRecord[] = [];

// The title first, then every field with a list cell, in registry order. The record page facts sit at the right on a phone.
function entityColumns(type: EntityType): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(type.fields);
  const isTitle = ({ field }: (typeof listed)[number]) => field.key === type.titleField;
  return [...listed.filter(isTitle), ...listed.filter((column) => !isTitle(column))].map(({ field, list: { Cell, minWidth } }) => ({
    id: field.key,
    header: field.label,
    minWidth,
    primary: field.key === type.titleField,
    fact: type.recordPage.facts.includes(field.key),
    cell: (record, plain) =>
      field.key === type.titleField ? entityTitle(type, record.values) : <Cell field={field} value={record.values[field.key]} plain={plain} />,
  }));
}

// Every record of a type; a row opens its record. Search, sort, filter and views come with the list toolkit.
export function EntityListPage({ type }: { type: EntityType }) {
  const list = useEntityList(type);
  const [creating, setCreating] = useState(false);
  const columns = useMemo(() => entityColumns(type), [type]);

  return (
    <Page
      title={type.labels.plural}
      layout="collection"
      actions={[{ label: newLabel(type), icon: PlusIcon, primary: true, onClick: () => setCreating(true) }]}
    >
      <DataTable
        rows={list.data ?? noRecords}
        columns={columns}
        rowId={(record) => record.id}
        rowLink={(record) => recordPath(type, record.id)}
        loading={list.isPending}
        error={list.isError ? list.error.message : null}
        emptyMessage={`No ${type.labels.plural.toLowerCase()} yet.`}
      />
      <CreateEntityDialog type={type} open={creating} onOpenChange={setCreating} />
    </Page>
  );
}
