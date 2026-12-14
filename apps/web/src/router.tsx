import { copy } from "@nextrole/shared";
import { createRootRoute, createRoute, createRouter, lazyRouteComponent, type RouterHistory, redirect } from "@tanstack/react-router";
import { installLayers, layerStepped } from "./components/history-layers";
import { installTrail } from "./components/history-trail";
import { pageScrollerSelectors } from "./components/page-scroller";
import { entityNav as defaultEntityNav, entityPages as defaultEntityPages } from "./entities/parts";
import { footerPages } from "./footer";
import { AppShell } from "./shell/AppShell";
import { libraryPages } from "./library";
import type { EntityNav, LoadPage, Nav, NavItem, PageRoute } from "./shell/nav";
import { NotFoundPage } from "./shell/NotFoundPage";
import { PlaceholderPage } from "./shell/PlaceholderPage";
import { AppError, PageError } from "./shell/RouteError";
import { unlistedPages, workspacePages } from "./workspace";

interface AppRouterOptions {
  entityNav?: EntityNav;
  entityPages?: readonly PageRoute[];
  history?: RouterHistory;
}

const placeholder =
  (title: string): LoadPage =>
  async () =>
  () => <PlaceholderPage title={title} />;

export function appNav(entityNav: EntityNav = defaultEntityNav): Nav {
  return {
    sections: [
      { label: copy.app.nav.workspace, items: workspacePages },
      { label: copy.app.nav.records, items: entityNav.records },
      { label: copy.app.nav.library, items: [...entityNav.library, ...libraryPages] },
    ],
    footer: footerPages,
    unlisted: unlistedPages,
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
  const navItems: NavItem[] = [...workspacePages, ...unlistedPages, ...libraryPages, ...footerPages];
  const pages: PageRoute[] = [...navItems.flatMap((item) => item.pages ?? [{ path: item.path, load: item.load ?? placeholder(item.label) }]), ...entityPages];
  const pageRoutes = pages.map((page) =>
    createRoute({ getParentRoute: () => rootRoute, path: page.path, component: lazyRouteComponent(() => page.load().then((component) => ({ component })), "component") }),
  );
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
    defaultPreload: "intent",
    defaultErrorComponent: PageError,
    scrollRestoration: (): boolean => !layerStepped(router),
    scrollToTopSelectors: ["window", ...pageScrollerSelectors],
  });
  installLayers(router);
  installTrail(router);
  return router;
}
