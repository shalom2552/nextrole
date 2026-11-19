import type { EntityType } from "@nextrole/shared";
import { Page } from "../components/Page";
import { EntityList } from "../lists/EntityList";

export function EntityListPage({ type }: { type: EntityType }) {
  return (
    <Page title={type.labels.title.many} layout="collection">
      <EntityList type={type} />
    </Page>
  );
}
