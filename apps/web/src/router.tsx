import { createRootRoute, createRoute, createRouter, type RouterHistory } from "@tanstack/react-router";
import { type EntityType, entityTypes as defaultEntityTypes } from "./entities";
import { AppShell, type NavSection } from "./shell/AppShell";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { workspacePages } from "./workspace";

interface AppRouterOptions {
  entityTypes?: readonly EntityType[];
  history?: RouterHistory;
}

export function createAppRouter({ entityTypes = defaultEntityTypes, history }: AppRouterOptions = {}) {
  const sections: NavSection[] = [
    { label: "Workspace", items: workspacePages },
    {
      label: "Entities",
      items: entityTypes.map((type) => ({ path: `/${type.slug}`, label: type.label, icon: type.icon })),
    },
  ];

  const rootRoute = createRootRoute({ component: () => <AppShell sections={sections} /> });
  const pageRoutes = sections
    .flatMap((section) => section.items)
    .map((item) =>
      createRoute({
        getParentRoute: () => rootRoute,
        path: item.path,
        component: () => <PlaceholderPage title={item.label} />,
      }),
    );

  return createRouter({ routeTree: rootRoute.addChildren(pageRoutes), history });
}
