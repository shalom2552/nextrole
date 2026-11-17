import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testId } from "../option-lists/fake-api";
import { MentionedInSection } from "./MentionedInSection";

let history: ReturnType<typeof createMemoryHistory>;

function renderSection(hits: unknown[], status = 200) {
  const fetch = vi.fn(async (url: string) =>
    status === 200 ? Response.json(url.startsWith("/api/mentions?") ? hits : []) : Response.json({ message: "The server is busy." }, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  history = createMemoryHistory();
  const router = createRouter({ routeTree: createRootRoute({ component: () => <MentionedInSection id={testId(1)} /> }), history });
  render(
    <QueryClientProvider client={createQueryClient()}>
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
    { type: "contacts", id: testId(2), title: "Ada Lovelace" },
    { type: "organizations", id: testId(3), title: "Acme" },
  ]);
  const region = await screen.findByRole("region", { name: "Mentioned in" });

  const rows = within(region).getAllByRole("link");
  expect(rows.map((row) => row.textContent)).toEqual(["ALAda LovelaceContact", expect.stringContaining("AcmeOrganization")]);
  expect(fetch).toHaveBeenCalledWith(`/api/mentions?to=${testId(1)}`, expect.anything());
});

test("an Application's row adds its role, since two Applications at one Organization share a name", async () => {
  const fetch = vi.fn(async (url: string) =>
    Response.json(
      url.startsWith("/api/mentions?")
        ? [{ type: "applications", id: testId(3), title: "Acme" }]
        : [{ id: testId(3), type: "applications", values: { role: "Staff Engineer" } }],
    ),
  );
  vi.stubGlobal("fetch", fetch);
  const router = createRouter({ routeTree: createRootRoute({ component: () => <MentionedInSection id={testId(1)} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  const row = await screen.findByRole("link", { name: /Acme/ });
  await waitFor(() => expect(row.textContent).toContain("Application·Staff Engineer"));
});

test("a row opens the mentioning record", async () => {
  renderSection([{ type: "organizations", id: testId(3), title: "Acme" }]);
  fireEvent.click(await screen.findByRole("link", { name: /Acme/ }));

  await waitFor(() => expect(history.location.pathname).toBe(`/organizations/${testId(3)}`));
});

test("nothing shows when no record mentions it", async () => {
  const fetch = renderSection([]);
  await waitFor(() => expect(fetch).toHaveBeenCalled());

  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByRole("region")).toBeNull();
});

test("a load that fails says so with Retry, rather than read as no mentions", async () => {
  const fetch = renderSection([], 500);
  const region = await screen.findByRole("region", { name: "Mentioned in" });

  expect(within(region).getByRole("alert")).toBeDefined();
  fireEvent.click(within(region).getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
});
