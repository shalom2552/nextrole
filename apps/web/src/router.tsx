import { createRootRoute, createRoute, createRouter, type RouterHistory, redirect } from "@tanstack/react-router";
import { pageScrollerSelectors } from "./components/page-scroller";
import { entityNav as defaultEntityNav, entityPages as defaultEntityPages } from "./entities/parts";
import { footerPages } from "./footer";
import { AppShell } from "./shell/AppShell";
import type { Nav, NavItem, PageRoute } from "./shell/nav";
import { NotFoundPage } from "./shell/NotFoundPage";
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

  const home = nav.sections[0]?.items[0];
  const rootRoute = createRootRoute({
    component: () => <AppShell nav={nav} />,
    // On the root route it renders inside the shell's outlet, so the nav stays.
    notFoundComponent: home && (() => <NotFoundPage home={home} />),
  });
  const navItems = [...workspacePages, ...footerPages];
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
            ...(item.index
              ? { component: item.index }
              : {
                  beforeLoad: () => {
                    throw redirect({ to: item.pages?.[0].path, replace: true });
                  },
                }),
          }),
        ]
      : [],
  );

  return createRouter({
    routeTree: rootRoute.addChildren([...pageRoutes, ...redirects]),
    history,
    // A new page opens at its top, whichever element scrolls the page.
    scrollToTopSelectors: ["window", ...pageScrollerSelectors],
  });
}
