import { copy } from "@nextrole/shared";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError, apiRequest } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { Loaded, LoadError } from "./LoadError";
import { Page } from "./Page";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const refused = () => new ApiError(copy.common.unexpectedError, 500);

function Rows({ queryFn }: { queryFn: () => Promise<string[]> }) {
  const query = useQuery({ queryKey: ["rows"], queryFn });
  return (
    <Loaded query={query} title="Couldn't load rows" loading={<p role="status">Loading</p>}>
      {(rows) => (
        <ul>
          {rows.map((row) => (
            <li key={row}>{row}</li>
          ))}
        </ul>
      )}
    </Loaded>
  );
}

function renderRows(queryFn: () => Promise<string[]>) {
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <Page title="Rows" layout="collection">
        <Rows queryFn={queryFn} />
      </Page>
    </QueryClientProvider>,
  );
  return client;
}

test("rows once loaded stay on screen when a refetch fails, with no error in their place", async () => {
  const queryFn = vi.fn<() => Promise<string[]>>().mockResolvedValueOnce(["Remote"]).mockRejectedValue(refused());
  const client = renderRows(queryFn);
  await screen.findByRole("listitem");

  await act(() => client.refetchQueries({ queryKey: ["rows"] }));
  await waitFor(() => expect(within(screen.getByRole("banner")).getByRole("status").textContent).not.toBe(""));

  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("listitem").textContent).toBe("Remote");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a first load that fails shows the failure, and Retry shows loading until it answers", async () => {
  let answer: (rows: string[]) => void = () => {};
  const queryFn = vi
    .fn<() => Promise<string[]>>()
    .mockRejectedValueOnce(refused())
    .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  renderRows(queryFn);

  fireEvent.click(await screen.findByRole("button", { name: copy.common.retry }));

  expect(await screen.findByRole("status")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  act(() => answer(["Office"]));
  expect((await screen.findByRole("listitem")).textContent).toBe("Office");
});

test("a server that gives no answer shows its failure from the first try, and the rows once a retry gets through", async () => {
  let up = false;
  const fetch = vi.fn(async () => (up ? Response.json(["Office"]) : new Response("", { status: 502 })));
  vi.stubGlobal("fetch", fetch);
  renderRows(() => apiRequest<string[]>("/api/rows"));

  expect(await screen.findByRole("button", { name: copy.common.retry })).toBeDefined();
  expect(fetch).toHaveBeenCalledTimes(1);

  up = true;
  expect((await screen.findByRole("listitem", {}, { timeout: 2000 })).textContent).toBe("Office");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("an inline failure shows its title as the catalog gives it, adding nothing", () => {
  render(<LoadError inline title={copy.lists.views.loadError} error={new TypeError("x")} onRetry={() => {}} />);

  expect(screen.getByRole("alert").querySelector("p")?.textContent).toBe(copy.lists.views.loadError);
});
