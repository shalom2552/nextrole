import type { EntityType } from "@jobtracker/shared";
import { PlusIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { Page } from "../components/Page";
import { EntityList } from "../lists/EntityList";
import { newLabel, newPath } from "./paths";

export function EntityListPage({ type }: { type: EntityType }) {
  const create: Action = { label: newLabel(type), icon: PlusIcon, primary: true, to: newPath(type) };
  return (
    <Page title={type.labels.plural} layout="collection" actions={[create]}>
      <EntityList type={type} />
    </Page>
  );
}
