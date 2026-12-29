import { copy } from "@nextrole/shared";
import { onlineManager, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError, apiRequest } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { panelBeside, resetPanelBeside } from "../entities/entity-pages-fixtures";
import { createAppRouter } from "../router";
import { Page } from "./Page";

const desktopWidth = window.innerWidth;

beforeEach(() => {
  window.innerWidth = 500;
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.innerWidth = desktopWidth;
  onlineManager.setOnline(true);
  localStorage.clear();
  resetPanelBeside();
});

const setupNav = {
  label: "Setup sections",
  items: [
    { label: "One", to: "/setup" },
    { label: "Two", to: "/setup-two" },
  ],
};

function renderPages(path: string) {
  const entityPages = [
    {
      path: "/things",
      load: async () => () => (
        <Page title="Things" layout="collection">
          list
        </Page>
      ),
    },
    {
      path: "/setup",
      load: async () => () => (
        <Page title="Setup" layout="config" nav={setupNav}>
          config
        </Page>
      ),
    },
    {
      path: "/setup-two",
      load: async () => () => (
        <Page title="Setup" layout="config" nav={setupNav}>
          config two
        </Page>
      ),
    },
    {
      path: "/things/1",
      load: async () => () => (
        <Page title="Thing one" layout="record" parent={{ to: "/things", label: "Things" }}>
          record
        </Page>
      ),
    },
  ];
  const router = createAppRouter({ entityNav: { records: [], library: [] }, entityPages, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

test("the page bar's breadcrumb links the parent, then shows the title", async () => {
  renderPages("/things/1");

  const title = await screen.findByRole("heading", { level: 1, name: "Thing one" });
  const breadcrumb = screen.getByRole("navigation", { name: copy.common.components.breadcrumb.label });
  const parent = within(breadcrumb).getByRole("link", { name: "Things" });
  expect(parent.getAttribute("href")).toBe("/things");
  expect(breadcrumb.contains(title)).toBe(true);
  expect(parent.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(parent);

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
});

test("the back arrow returns to the page the user came from, not the parent", async () => {
  const router = renderPages("/");
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  await router.navigate({ to: "/things/1" });

  fireEvent.click(await screen.findByRole("button", { name: copy.common.back }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
});

test("opened with no history, the back arrow goes to the parent", async () => {
  renderPages("/things/1");

  fireEvent.click(await screen.findByRole("button", { name: copy.common.back }));

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
});

test("a config page has a back arrow beside its plain title, going back in history", async () => {
  const router = renderPages("/");
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  await router.navigate({ to: "/setup" });
  await screen.findByRole("heading", { level: 1, name: "Setup" });
  expect(screen.queryByRole("navigation", { name: copy.common.components.breadcrumb.label })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
});

test("on a phone a config page's section switch sits alone in a fill row, so it spans the page", async () => {
  renderPages("/setup");
  const nav = await screen.findByRole("navigation", { name: "Setup sections" });

  expect(nav.parentElement?.hasAttribute("data-fill-row")).toBe(true);
  expect(nav.parentElement?.children).toHaveLength(1);
});

test("a config page scrolls its panel alone, so the section nav and the panel's frame hold still", async () => {
  window.innerWidth = desktopWidth;
  renderPages("/setup");
  const nav = await screen.findByRole("navigation", { name: "Setup sections" });
  const scroller = screen.getByText("config").closest("[data-config-scroller]");

  expect(scroller).not.toBeNull();
  expect(scroller?.contains(nav)).toBe(false);
});

test("choosing a config section hands focus to that section's panel, so the keys scroll it", async () => {
  window.innerWidth = desktopWidth;
  renderPages("/setup");
  const link = within(await screen.findByRole("navigation", { name: "Setup sections" })).getByRole("link", { name: "Two" });
  link.focus();
  fireEvent.click(link, { detail: 1 });

  const panel = (await screen.findByText("config two")).closest("[data-config-scroller]");
  await waitFor(() => expect(document.activeElement).toBe(panel));
});

test("choosing a config section with the keyboard keeps focus on the section's tab", async () => {
  window.innerWidth = desktopWidth;
  renderPages("/setup");
  const link = within(await screen.findByRole("navigation", { name: "Setup sections" })).getByRole("link", { name: "Two" });
  link.focus();
  fireEvent.click(link, { detail: 0 });

  await screen.findByText("config two");
  await waitFor(() => expect(document.activeElement).toBe(within(screen.getByRole("navigation", { name: "Setup sections" })).getByRole("link", { name: "Two" })));
});

test("a page without a parent shows the title alone", async () => {
  renderPages("/things");

  expect(await screen.findByRole("heading", { level: 1, name: "Things" })).toBeDefined();
  expect(screen.queryByRole("navigation", { name: copy.common.components.breadcrumb.label })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.back })).toBeNull();
});

test("the document title follows the page: title, then its parent, then the app", async () => {
  const router = renderPages("/things");
  await screen.findByRole("heading", { level: 1, name: "Things" });
  expect(document.title).toBe(`Things - ${copy.app.appName}`);

  await router.navigate({ to: "/things/1" });
  await screen.findByRole("heading", { level: 1, name: "Thing one" });
  expect(document.title).toBe(`Thing one - Things - ${copy.app.appName}`);
});

function Thing({ queryFn }: { queryFn: () => Promise<string> }) {
  const query = useQuery({ queryKey: ["thing"], queryFn });
  return (
    <Page title="Thing" layout="collection">
      {query.data}
    </Page>
  );
}

test("the bar says quietly when data on screen failed to refresh, and goes once a refetch brings it up to date", async () => {
  const client = createQueryClient();
  let fail = false;
  const queryFn = async () => {
    if (fail) throw new ApiError(copy.common.unexpectedError, 500);
    return "Loaded thing";
  };
  render(
    <QueryClientProvider client={client}>
      <Thing queryFn={queryFn} />
    </QueryClientProvider>,
  );
  await screen.findByText("Loaded thing");
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("");
  expect(status.className).not.toMatch(/\bhidden\b/);

  fail = true;
  await act(() => client.refetchQueries());
  await waitFor(() => expect(status.textContent).not.toBe(""));
  const failed = status.textContent;
  expect(screen.getByText("Loaded thing")).toBeDefined();
  act(() => onlineManager.setOnline(false));
  expect(status.textContent).not.toBe("");
  expect(status.textContent).not.toBe(failed);

  fail = false;
  act(() => onlineManager.setOnline(true));
  await act(() => client.refetchQueries());
  await waitFor(() => expect(status.textContent).toBe(""));
});

test("the bar says a refresh failed after the first try with no answer, while the retries still wait", async () => {
  const client = createQueryClient();
  let up = true;
  const fetch = vi.fn(async () => (up ? Response.json("Loaded thing") : new Response("", { status: 502 })));
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider client={client}>
      <Thing queryFn={() => apiRequest<string>("/api/thing")} />
    </QueryClientProvider>,
  );
  await screen.findByText("Loaded thing");
  const status = screen.getByRole("status");

  up = false;
  act(() => void client.refetchQueries());

  await waitFor(() => expect(status.textContent).not.toBe(""));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Loaded thing")).toBeDefined();
  await act(() => client.cancelQueries());
});

function renderRecordWithPanel() {
  const entityPages = [
    {
      path: "/things/1",
      load: async () => () => (
        <Page title="Thing one" layout="record" parent={{ to: "/things", label: "Things" }} panel={<div>Side details</div>}>
          Main body
        </Page>
      ),
    },
  ];
  const router = createAppRouter({ entityNav: { records: [], library: [] }, entityPages, history: createMemoryHistory({ initialEntries: ["/things/1"] }) });
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("on wide screens the record side panel collapses and reopens from the panel divider and remembers its state", async () => {
  window.innerWidth = desktopWidth;
  panelBeside();
  const view = renderRecordWithPanel();

  expect(await screen.findByText("Side details")).toBeDefined();
  const hide = screen.getByRole("button", { name: copy.common.components.record.hidePanel });
  expect(hide.closest("header")).toBeNull();
  expect(hide.closest('[data-slot="record-divider"]')).not.toBeNull();
  expect(hide.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(hide);
  expect(screen.queryByText("Side details")).toBeNull();
  const show = screen.getByRole("button", { name: copy.common.components.record.showPanel });
  expect(show.getAttribute("aria-expanded")).toBe("false");

  view.unmount();
  renderRecordWithPanel();
  await screen.findByText("Main body");
  expect(screen.queryByText("Side details")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: copy.common.components.record.showPanel }));
  expect(await screen.findByText("Side details")).toBeDefined();
});

test("on a phone the record side panel stays visible below the body with no divider toggle", async () => {
  renderRecordWithPanel();

  expect(await screen.findByText("Side details")).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.common.components.record.hidePanel })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.components.record.showPanel })).toBeNull();
});

test("on wide screens toggling the record side panel fades out until its transition ends and fades back in, without sliding on initial load", async () => {
  window.innerWidth = desktopWidth;
  panelBeside();
  Object.defineProperty(HTMLElement.prototype, "getAnimations", { configurable: true, value: () => [{} as Animation] });
  try {
    renderRecordWithPanel();
    await screen.findByText("Side details");
    const panel = document.querySelector<HTMLElement>('[data-slot="record-panel"]');
    expect(panel?.hasAttribute("data-animated")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: copy.common.components.record.hidePanel }));
    const closing = document.querySelector<HTMLElement>('[data-slot="record-panel"]');
    expect(closing?.dataset.state).toBe("closed");
    expect(closing?.hasAttribute("inert")).toBe(true);

    Object.defineProperty(HTMLElement.prototype, "getAnimations", { configurable: true, value: () => [] });
    fireEvent.transitionEnd(closing as HTMLElement);
    expect(document.querySelector('[data-slot="record-panel"]')).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: copy.common.components.record.showPanel }));
    const reopened = document.querySelector<HTMLElement>('[data-slot="record-panel"]');
    expect(reopened?.dataset.state).toBe("open");
    expect(reopened?.hasAttribute("data-animated")).toBe(true);
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
  }
});

test("a record opened with its side panel closed never draws the panel, even where a leaving one would fade", async () => {
  window.innerWidth = desktopWidth;
  panelBeside();
  localStorage.setItem("nextrole:record-panel", "closed");
  Object.defineProperty(HTMLElement.prototype, "getAnimations", { configurable: true, value: () => [{} as Animation] });
  try {
    renderRecordWithPanel();
    await screen.findByRole("button", { name: copy.common.components.record.showPanel });
    expect(document.querySelector('[data-slot="record-panel"]')).toBeNull();
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
  }
});

test("a mouse press on the side panel's toggle leaves focus on it", async () => {
  window.innerWidth = desktopWidth;
  panelBeside();
  renderRecordWithPanel();
  const toggle = await screen.findByRole("button", { name: copy.common.components.record.hidePanel });

  act(() => toggle.focus());
  fireEvent.click(toggle, { detail: 1 });

  expect(document.activeElement).toBe(await screen.findByRole("button", { name: copy.common.components.record.showPanel }));
});
