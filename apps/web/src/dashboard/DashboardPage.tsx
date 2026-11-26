import { copy, type Dashboard, presetOf } from "@nextrole/shared";
import { LayoutDashboardIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../components/EmptyState";
import { Loaded } from "../components/LoadError";
import { Page } from "../components/Page";
import { useDashboard } from "./api";
import { DashboardGrid } from "./DashboardGrid";
import { shownWidgets } from "./kinds";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard();
  return (
    <Page title={copy.app.nav.dashboard} layout="collection">
      <Loaded query={query} title={words.loadError} loading={<Skeleton role="status" aria-label={copy.common.loadingLabel} className="m-edge h-loading-card" />}>
        {(dashboard) => <DashboardWidgets dashboard={dashboard} />}
      </Loaded>
    </Page>
  );
}

function DashboardWidgets({ dashboard }: { dashboard: Dashboard }) {
  const widgets = shownWidgets(dashboard.widgets);
  if (widgets.length === 0) return <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description} />;
  return <DashboardGrid preset={presetOf(dashboard.preset)} widgets={widgets} />;
}
