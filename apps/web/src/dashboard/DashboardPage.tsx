import { copy, type Dashboard, type SourceNames, type Widget, widgetNamedBy } from "@nextrole/shared";
import { LayoutDashboardIcon } from "lucide-react";
import { useMemo } from "react";
import { EmptyState } from "../components/EmptyState";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { useNoteTitles } from "../notes/api";
import { useViewNames } from "../views/api";
import { useDashboard } from "./api";
import { Board } from "./board/Board";
import { shownWidgets, widgetKinds } from "./kinds";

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
  const shown = useMemo(() => new Map(shownWidgets(dashboard.widgets, widgetKinds, names).map((widget) => [widget.widget.id, widget])), [dashboard, names]);
  const drawn = useMemo(() => ({ ...dashboard, widgets: dashboard.widgets.filter((widget) => shown.has(widget.id)) }), [dashboard, shown]);
  if (names === undefined) return dashboardLoading;
  if (shown.size === 0) return <EmptyState icon={LayoutDashboardIcon} title={words.empty.title} description={words.empty.description} />;
  return <Board dashboard={drawn} shown={shown} />;
}
