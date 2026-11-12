import { createRootRoute, createRoute, createRouter, type RouterHistory, redirect } from "@tanstack/react-router";
import { pageScrollerSelectors } from "./components/page-scroller";
import { entityNav as defaultEntityNav, entityPages as defaultEntityPages } from "./entities/parts";
import { footerPages } from "./footer";
import { AppShell } from "./shell/AppShell";
import type { Nav, NavItem, PageRoute } from "./shell/nav";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { workspacePages } from "./workspace";

interface AppRouterOptions {
  entityNav?: readonly NavItem[];
  entityPages?: readonly PageRoute[];
  history?: RouterHistory;
}

export function createAppRouter({ entityNav = defaultEntityNav, entityPages = defaultEntityPages, history }: AppRouterOptions = {}) {
  const nav: Nav = {
    sections: [
      { label: "Workspace", items: workspacePages },
      { label: "Collections", items: entityNav },
    ],
    footer: footerPages,
  };

  const rootRoute = createRootRoute({ component: () => <AppShell nav={nav} /> });
  // Entity nav entries open pages from `entityPages`; every other entry is its own page, or its sub-pages.
  const navItems = [...workspacePages, ...footerPages];
  const pages: PageRoute[] = [
    ...navItems.flatMap((item) => item.pages ?? [{ path: item.path, page: item.page ?? (() => <PlaceholderPage title={item.label} />) }]),
    ...entityPages,
  ];
  const pageRoutes = pages.map((page) => createRoute({ getParentRoute: () => rootRoute, path: page.path, component: page.page }));
  // An entry with sub-pages opens the first.
  const redirects = navItems.flatMap((item) =>
    item.pages
      ? [
          createRoute({
            getParentRoute: () => rootRoute,
            path: item.path,
            beforeLoad: () => {
              throw redirect({ to: item.pages?.[0].path, replace: true });
            },
          }),
        ]
      : [],
  );

  // A new page opens at its top, whichever element scrolls the page.
  return createRouter({
    routeTree: rootRoute.addChildren([...pageRoutes, ...redirects]),
    history,
    scrollToTopSelectors: ["window", ...pageScrollerSelectors],
  });
}
