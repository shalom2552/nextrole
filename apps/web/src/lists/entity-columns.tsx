import {
  type EntityRecord,
  type EntitySlug,
  type ListContext,
  type ListField,
  type ListGroup,
  localDay,
  type OptionListDefinition,
  type OptionListRef,
  readDate,
  type ResolvedEntityType,
  recordIdentity,
  isArchived,
} from "@nextrole/shared";
import { settledQuery } from "../api/query-client";
import { MarkedName } from "../components/ArchivedMark";
import type { DataTableColumn, RowDay, TableGroup } from "../components/DataTable";
import type { OptionSource } from "../entities/fields/cells";
import { blankWhenEmpty, listedFields } from "../entities/fields/list-parts";
import { entityLooks } from "../entities/look";

const titleMinWidth = 200;

export function entityColumns(type: ResolvedEntityType, fields: readonly ListField[], shown: readonly string[], today: string): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(shown.flatMap((key) => type.fields.find((field) => field.key === key) ?? []));
  const sortable = new Set(fields.filter((field) => field.sortKey !== null).map((field) => field.key));
  const look = entityLooks[type.slug as EntitySlug];
  const facts: readonly string[] = look?.stackedFacts ?? type.recordPage.facts;
  return listed.map(({ field, list: { Cell, minWidth, numeric } }) => ({
    id: field.key,
    header: field.label,
    minWidth: Math.max(look?.columnWidths?.[field.key] ?? minWidth, field.key === type.titleField ? titleMinWidth : 0),
    primary: field.key === type.titleField,
    fact: facts.includes(field.key),
    ...(look?.stackedOff?.includes(field.key) && { stacked: false }),
    sortable: sortable.has(field.key),
    numeric,
    none: blankWhenEmpty(field) && !look?.dashed?.includes(field.key) ? "" : look?.noValue?.[field.key],
    cell: (record, plain) =>
      field.key === type.titleField ? (
        <MarkedName name={recordIdentity(type, record).title} archived={isArchived(record)} compact />
      ) : (
        <Cell field={field} value={record.values[field.key]} plain={plain && field.kind !== "singleOption"} related={record.related} values={record.values} today={today} />
      ),
  }));
}

export function rowDays(fields: readonly ListField[], keys: readonly (string | null | undefined)[], context: ListContext, today: string): readonly RowDay<EntityRecord>[] {
  return [...new Set(keys)].flatMap((key) => {
    const field = fields.find((one) => one.key === key && one.filter === "date");
    if (!field) return [];
    return {
      id: field.key,
      label: field.label,
      text: (record: EntityRecord) => {
        const day = localDay(field.filterValue(record, context));
        return day && readDate(day, today);
      },
    };
  });
}

type DefinitionOf = (list: OptionListRef) => OptionListDefinition;

type ColorOf = (list: OptionListRef, color: string) => string | undefined;

export function optionSourceOf(listOptions: ListContext["options"], definitionOf: DefinitionOf, colorOf: ColorOf) {
  return (list: OptionListRef): OptionSource => ({
    definition: definitionOf(list),
    options: settledQuery(listOptions(list)),
    hexOf: (color) => colorOf(list, color),
  });
}

export function tableGroups<Group extends ListGroup<EntityRecord>>(groups: readonly Group[], colorOf: ColorOf): TableGroup<EntityRecord>[] {
  return groups.map(({ color, ...group }) => ({ ...group, color: color && colorOf(color.list, color.color) }));
}
