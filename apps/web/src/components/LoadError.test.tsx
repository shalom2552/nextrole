import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { Loaded } from "./LoadError";

afterEach(() => {
  vi.restoreAllMocks();
});

const refused = () => new ApiError("Something went wrong. Try again.", 500);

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
      <Rows queryFn={queryFn} />
    </QueryClientProvider>,
  );
  return client;
}

test("rows once loaded stay on screen when a refetch fails, with no error in their place", async () => {
  const queryFn = vi.fn<() => Promise<string[]>>().mockResolvedValueOnce(["Remote"]).mockRejectedValue(refused());
  const client = renderRows(queryFn);
  await screen.findByRole("listitem");

  await act(() => client.refetchQueries({ queryKey: ["rows"] }));
  // TanStack tells its observers on a zero timeout, after the refetch's promise settles.
  await act(() => new Promise((resolve) => setTimeout(resolve)));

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

  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

  expect(await screen.findByRole("status")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  act(() => answer(["Office"]));
  expect((await screen.findByRole("listitem")).textContent).toBe("Office");
});
