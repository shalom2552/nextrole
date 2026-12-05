import { copy, type Dashboard, phoneOrder, type SourceNames, type Widget, widgetNamedBy } from "@nextrole/shared";
import { LayoutDashboardIcon } from "lucide-react";
import { useMemo } from "react";
import { EmptyState } from "../components/EmptyState";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { useNoteTitles } from "../notes/api";
import { useViewNames } from "../views/api";
import { useDashboard } from "./api";
import { shownWidgets, widgetKinds } from "./kinds";
import { WidgetFrame } from "./WidgetFrame";

const words = copy.dashboard;

export function DashboardPage() {
  const query = useDashboard();
  return (
    <Page title={copy.app.nav.dashboard} layout="collection">
      <Loaded query={query} title={words.loadError} loading={dashboardLoading}>
        {(dashboard) => <DashboardWidgets dashboard={dashboard} />}
      </Loaded>
    </Page>
  );
}

const dashboardLoading = <LoadingBlock size="card" className="m-edge" />;

function useSourceNames(placed: readonly Widget[]): SourceNames | undefined {
  const named = placed.flatMap((widget) => widgetNamedBy(widget) ?? []);
  const views = useViewNames(named.some(({ source }) => source === "views"));
  const notes = useNoteTitles([...new Set(named.flatMap(({ source, id }) => (source === "notes" ? [id] : [])))]);
  return useMemo(() => views && new Map([...views, ...notes]), [views, notes]);
}

function DashboardWidgets({ dashboard }: { dashboard: Dashboard }) {
  const names = useSourceNames(dashboard.widgets);
  const widgets = useMemo(() => {
    const byId = new Map(shownWidgets(dashboard.widgets, widgetKinds, names).map((shown) => [shown.widget.id, shown]));
    return phoneOrder(dashboard).flatMap((widget) => byId.get(widget.id) ?? []);
  }, [dashboard, names]);
  if (names === undefined) return dashboardLoading;
  if (widgets.length === 0) return <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description} />;
  return (
    <div data-slot="dashboard-column" className="grid grid-cols-1 gap-card p-edge">
      {widgets.map((shown) => (
        <div key={shown.widget.id} data-slot="dashboard-widget" data-widget-id={shown.widget.id} tabIndex={-1} className="grid min-w-0 rounded-card">
          <WidgetFrame shown={shown} />
        </div>
      ))}
    </div>
  );
}
