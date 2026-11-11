import { createRootRoute, createRoute, createRouter, type RouterHistory } from "@tanstack/react-router";
import { entityNav as defaultEntityNav, entityPages as defaultEntityPages } from "./entities/parts";
import { footerPages } from "./footer";
import { AppShell, type NavItem, type NavSection, type PageRoute } from "./shell/AppShell";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { workspacePages } from "./workspace";

interface AppRouterOptions {
  entityNav?: readonly NavItem[];
  entityPages?: readonly PageRoute[];
  history?: RouterHistory;
}

export function createAppRouter({ entityNav = defaultEntityNav, entityPages = defaultEntityPages, history }: AppRouterOptions = {}) {
  const sections: NavSection[] = [
    { label: "Workspace", items: workspacePages },
    { label: "Entities", items: entityNav },
  ];

  const rootRoute = createRootRoute({ component: () => <AppShell sections={sections} footer={footerPages} /> });
  // Entity nav entries open pages from `entityPages`; every other entry is its own page.
  const pages: PageRoute[] = [
    ...[...workspacePages, ...footerPages].map((item) => ({
      path: item.path,
      page: item.page ?? (() => <PlaceholderPage title={item.label} />),
    })),
    ...entityPages,
  ];
  const pageRoutes = pages.map((page) =>
    createRoute({ getParentRoute: () => rootRoute, path: page.path, component: page.page }),
  );

  return createRouter({ routeTree: rootRoute.addChildren(pageRoutes), history });
}
