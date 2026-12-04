import { copy } from "@nextrole/shared";
import { createRootRoute, createRoute, createRouter, type RouterHistory, redirect } from "@tanstack/react-router";
import { archiveNavItem } from "./archive/nav";
import { installLayers } from "./components/history-layers";
import { installTrail } from "./components/history-trail";
import { pageScrollerSelectors } from "./components/page-scroller";
import { entityNav as defaultEntityNav, entityPages as defaultEntityPages } from "./entities/parts";
import { footerPages } from "./footer";
import { AppShell } from "./shell/AppShell";
import type { Nav, NavItem, PageRoute } from "./shell/nav";
import { NotFoundPage } from "./shell/NotFoundPage";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { AppError, PageError } from "./shell/RouteError";
import { workspacePages } from "./workspace";

interface AppRouterOptions {
  entityNav?: readonly NavItem[];
  entityPages?: readonly PageRoute[];
  history?: RouterHistory;
}

export function appNav(entityNav: readonly NavItem[] = defaultEntityNav): Nav {
  return {
    sections: [
      { label: copy.app.nav.workspace, items: workspacePages },
      { label: copy.app.nav.collections, items: [...entityNav, archiveNavItem] },
    ],
    footer: footerPages,
  };
}

export function createAppRouter({ entityNav = defaultEntityNav, entityPages = defaultEntityPages, history }: AppRouterOptions = {}) {
  const nav = appNav(entityNav);

  const home = nav.sections[0]?.items[0];
  const rootRoute = createRootRoute({
    component: () => <AppShell nav={nav} />,
    errorComponent: AppError,
    notFoundComponent: home && (() => <NotFoundPage home={home} />),
  });
  const navItems = [...workspacePages, archiveNavItem, ...footerPages];
  const pages: PageRoute[] = [
    ...navItems.flatMap((item) => item.pages ?? [{ path: item.path, page: item.page ?? (() => <PlaceholderPage title={item.label} />) }]),
    ...entityPages,
  ];
  const pageRoutes = pages.map((page) => createRoute({ getParentRoute: () => rootRoute, path: page.path, component: page.page }));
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

  const router = createRouter({
    routeTree: rootRoute.addChildren([...pageRoutes, ...redirects]),
    history,
    defaultErrorComponent: PageError,
    scrollRestoration: true,
    scrollToTopSelectors: ["window", ...pageScrollerSelectors],
  });
  installLayers(router);
  installTrail(router);
  return router;
}
