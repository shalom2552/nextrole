import { copy, dayOf, readDate } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testId } from "../option-lists/fake-api";
import { MentionedInSection } from "./MentionedInSection";

const shown = (at: string) => readDate(at, dayOf(new Date()), { time: true });

let history: ReturnType<typeof createMemoryHistory>;
let client: ReturnType<typeof createQueryClient>;

function renderSection(hits: unknown[], status = 200) {
  const fetch = vi.fn(async (url: string) => (status === 200 ? Response.json(url.startsWith("/api/mentions?") ? hits : []) : Response.json({ message: "The server is busy." }, { status })));
  vi.stubGlobal("fetch", fetch);
  history = createMemoryHistory();
  client = createQueryClient();
  const router = createRouter({ routeTree: createRootRoute({ component: () => <MentionedInSection id={testId(1)} /> }), history });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("lists the records that mention it, with their type", async () => {
  const fetch = renderSection([
    { type: "contacts", id: testId(2), title: "Ada Lovelace", via: [] },
    { type: "organizations", id: testId(3), title: "Acme", via: [] },
  ]);
  const region = await screen.findByRole("region", { name: copy.records.mentions.title });

  const rows = within(region).getAllByRole("link");
  expect(rows.map((row) => row.textContent)).toEqual([`ALAda Lovelace${copy.terms.contact.title.one}`, expect.stringContaining(`Acme${copy.terms.organization.title.one}`)]);
  expect(fetch).toHaveBeenCalledWith(`/api/mentions?to=${testId(1)}`, expect.anything());
});

test("a row adds its record's subtitle, so two Applications at one Organization tell apart, with no other load", async () => {
  const fetch = renderSection([{ type: "applications", id: testId(3), title: "Acme", subtitle: "Staff Engineer", via: [] }]);

  const row = await screen.findByRole("link", { name: /Acme/ });
  expect(row.textContent).toContain("Staff Engineer");
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`/api/mentions?to=${testId(1)}`]);
});

test("a row there through a relation field names the field in place of its type", async () => {
  renderSection([{ type: "applications", id: testId(3), title: "Acme", subtitle: "Staff Engineer", via: ["Referred by"] }]);

  const row = await screen.findByRole("link", { name: /Acme/ });
  expect(row.textContent).toContain("Referred by");
  expect(row.textContent).not.toContain(copy.terms.application.title.one);
});

test("a row opens the mentioning record", async () => {
  renderSection([{ type: "organizations", id: testId(3), title: "Acme", via: [] }]);
  fireEvent.click(await screen.findByRole("link", { name: /Acme/ }));

  await waitFor(() => expect(history.location.pathname).toBe(`/organizations/${testId(3)}`));
});

test("nothing shows when no record mentions it", async () => {
  const fetch = renderSection([]);
  await waitFor(() => expect(fetch.mock.calls.length > 0 && client.isFetching() === 0).toBe(true));

  expect(screen.queryByRole("region")).toBeNull();
});

test("a load that fails says so with Retry, rather than read as no mentions", async () => {
  const fetch = renderSection([], 500);
  const region = await screen.findByRole("region", { name: copy.records.mentions.title });

  expect(within(region).getByRole("alert")).toBeDefined();
  fireEvent.click(within(region).getByRole("button", { name: copy.common.retry }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
});

test("an Interaction whose notes mention the record is listed too, with its date in words", async () => {
  const name = copy.records.interactions.name("call", "outgoing", ["Ada Lovelace"]);
  const at = "2026-11-09T14:40:00.000Z";
  renderSection([{ type: "interactions", id: testId(4), title: name, subtitle: at, via: [] }]);

  const row = await screen.findByRole("link", { name: new RegExp(name) });
  expect(row.getAttribute("href")).toBe(`/interactions/${testId(4)}`);
  expect(row.textContent).toContain(copy.terms.interaction.title.one);
  expect(row.textContent).toContain(shown(at));
  expect(row.textContent).not.toContain(at);
});

test("a Block reads its start day and time as its second line, so two parts of one series tell apart", async () => {
  const first = "2026-12-01T09:00:00.000Z";
  const later = "2026-12-14T09:00:00.000Z";
  renderSection([
    { type: "blocks", id: testId(5), title: "Calls", subtitle: first, via: [] },
    { type: "blocks", id: testId(6), title: "Calls", subtitle: later, via: [] },
  ]);

  const rows = await screen.findAllByRole("link", { name: /Calls/ });
  expect(rows.map((row) => row.textContent?.includes(shown(first)))).toEqual([true, false]);
  expect(rows[1]?.textContent).toContain(shown(later));
});
