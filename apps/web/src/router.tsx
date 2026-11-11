import { createRootRoute, createRoute, createRouter, type RouterHistory } from "@tanstack/react-router";
import { entityNav as defaultEntityNav } from "./entities";
import { AppShell, type NavItem, type NavSection } from "./shell/AppShell";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { settingsNavItem } from "./settings/nav";
import { workspacePages } from "./workspace";

interface AppRouterOptions {
  entityNav?: readonly NavItem[];
  history?: RouterHistory;
}

export function createAppRouter({ entityNav = defaultEntityNav, history }: AppRouterOptions = {}) {
  const sections: NavSection[] = [
    { label: "Workspace", items: workspacePages },
    { label: "Entities", items: entityNav },
  ];

  const footer: NavItem[] = [settingsNavItem];

  const rootRoute = createRootRoute({ component: () => <AppShell sections={sections} footer={footer} /> });
  const pageRoutes = [...sections.flatMap((section) => section.items), ...footer].map((item) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path: item.path,
      component: item.page ?? (() => <PlaceholderPage title={item.label} />),
    }),
  );

  return createRouter({ routeTree: rootRoute.addChildren(pageRoutes), history });
}
