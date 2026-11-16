import type { EntityType } from "@jobtracker/shared";
import { Page } from "../components/Page";
import { EntityList } from "../lists/EntityList";

export function EntityListPage({ type }: { type: EntityType }) {
  return (
    <Page title={type.labels.plural} layout="collection">
      <EntityList type={type} />
    </Page>
  );
}
