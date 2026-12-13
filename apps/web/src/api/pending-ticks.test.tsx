import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { aimTick, usePendingTicks } from "./pending-ticks";

const key = ["task"];

function Tick({ done, seen }: { done: boolean; seen: boolean[] }) {
  const aim = usePendingTicks().get("task:1");
  seen.push(aim ?? done);
  return null;
}

function Shown({ seen }: { seen: boolean[] }) {
  const { data } = useQuery({ queryKey: key, queryFn: () => false, initialData: false, staleTime: Number.POSITIVE_INFINITY });
  return <Tick done={data} seen={seen} />;
}

test("a tick that settles never shows its old state between the aim and the saved answer", async () => {
  const queryClient = new QueryClient();
  const seen: boolean[] = [];
  render(
    <QueryClientProvider client={queryClient}>
      <Shown seen={seen} />
    </QueryClientProvider>,
  );
  act(() => aimTick(queryClient, "task:1", true));
  await waitFor(() => expect(seen.at(-1)).toBe(true));
  const from = seen.length;

  act(() => {
    queryClient.setQueryData(key, true);
    aimTick(queryClient, "task:1", undefined);
  });
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

  expect(seen.slice(from)).not.toContain(false);
});
