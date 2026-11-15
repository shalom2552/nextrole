import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { testId } from "../option-lists/fake-api";
import { MentionedInCard } from "./MentionedInCard";

let history: ReturnType<typeof createMemoryHistory>;

function renderCard(hits: unknown[]) {
  const fetch = vi.fn(async (url: string) => Response.json(url.startsWith("/api/mentions?") ? hits : []));
  vi.stubGlobal("fetch", fetch);
  history = createMemoryHistory();
  const router = createRouter({ routeTree: createRootRoute({ component: () => <MentionedInCard id={testId(1)} /> }), history });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("lists the records that mention it, with their type, and a count", async () => {
  const fetch = renderCard([
    { type: "contacts", id: testId(2), title: "Ada Lovelace" },
    { type: "organizations", id: testId(3), title: "Acme" },
  ]);
  const region = await screen.findByRole("region", { name: "Mentioned in" });

  const rows = within(region).getAllByRole("link");
  expect(rows.map((row) => row.textContent)).toEqual(["ALAda LovelaceContact", expect.stringContaining("AcmeOrganization")]);
  expect(within(region).getByText("2")).toBeDefined();
  expect(fetch).toHaveBeenCalledWith(`/api/mentions?to=${testId(1)}`, expect.anything());
});

test("a row opens the mentioning record", async () => {
  renderCard([{ type: "organizations", id: testId(3), title: "Acme" }]);
  fireEvent.click(await screen.findByRole("link", { name: /Acme/ }));

  await waitFor(() => expect(history.location.pathname).toBe(`/organizations/${testId(3)}`));
});

test("nothing shows when no record mentions it", async () => {
  const fetch = renderCard([]);
  await waitFor(() => expect(fetch).toHaveBeenCalled());

  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByRole("region")).toBeNull();
});
