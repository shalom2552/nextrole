import { applicationType, copy } from "@nextrole/shared";
import { Page } from "../components/Page";
import { EntityList } from "../lists/EntityList";

export function PipelinePage() {
  return (
    <Page title={copy.app.nav.pipeline} layout="collection">
      <EntityList type={applicationType} viewKey="pipeline" />
    </Page>
  );
}
