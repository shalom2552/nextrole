import type { EntityRecord, EntityType } from "@nextrole/shared";
import type { ReactNode } from "react";
import { Page } from "../components/Page";
import { EntityList } from "../lists/EntityList";

export type RowLead = (record: EntityRecord) => ReactNode;

export function EntityListPage({ type, rowLead, addRow }: { type: EntityType; rowLead?: RowLead | undefined; addRow?: ReactNode }) {
  return (
    <Page title={type.labels.title.many} layout="collection">
      <EntityList type={type} rowLead={rowLead} addRow={addRow} />
    </Page>
  );
}
