import { applicationType, emptyEntityValues } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testRecord } from "../entities/fake-api";
import { testId } from "../option-lists/fake-api";
import { useCardMoves } from "./use-card-moves";

afterEach(() => vi.unstubAllGlobals());

const [applied, wishlist, saved] = [testId(20), testId(21), testId(22)];
const card = testRecord(1, { ...emptyEntityValues(applicationType), stage: applied });

test("two quick moves of one card are sent one at a time, in order, and the card shows the last one until it is answered", async () => {
  const sent: unknown[] = [];
  const answers: (() => void)[] = [];
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
    const values = JSON.parse(String(init?.body));
    sent.push(values);
    return new Promise<Response>((resolve) => {
      answers.push(() => resolve(Response.json({ data: { ...card, values: { ...card.values, ...values } }, change: null })));
    });
  });
  const queryClient = createQueryClient();
  const { result } = renderHook(() => useCardMoves(applicationType, [card]), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  const stageShown = () => result.current.records?.[0]?.values.stage;
  const answer = (move: number) => act(async () => answers[move]?.());

  act(() => {
    result.current.move(card, "stage", wishlist, "Acme");
    result.current.move(card, "stage", saved, "Acme");
  });
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(stageShown()).toBe(saved);
  expect(sent).toEqual([{ stage: wishlist }]);

  await answer(0);
  await waitFor(() => expect(sent).toEqual([{ stage: wishlist }, { stage: saved }]));
  expect(stageShown()).toBe(saved);

  await answer(1);
  await waitFor(() => expect(stageShown()).toBe(applied));
});

function holding(reply: (values: unknown) => Response) {
  const answers: (() => void)[] = [];
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
    const values = JSON.parse(String(init?.body));
    return new Promise<Response>((resolve) => {
      answers.push(() => resolve(reply(values)));
    });
  });
  const queryClient = createQueryClient();
  const hook = renderHook(({ answeredAt }: { answeredAt: number }) => useCardMoves(applicationType, [card], answeredAt), {
    initialProps: { answeredAt: 1 },
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  const answer = async () => {
    await waitFor(() => expect(answers).toHaveLength(1));
    await act(async () => answers[0]?.());
  };
  return { ...hook, answer, stageShown: () => hook.result.current.records?.[0]?.values.stage };
}

test("told when its records were answered, a moved card keeps its move after the write until records answered later arrive", async () => {
  const { result, rerender, answer, stageShown } = holding((values) => Response.json({ data: { ...card, values: { ...card.values, ...(values as object) } }, change: null }));

  act(() => result.current.move(card, "stage", wishlist, "Acme"));
  await answer();
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(stageShown()).toBe(wishlist);

  rerender({ answeredAt: 2 });
  expect(stageShown()).toBe(wishlist);

  rerender({ answeredAt: Date.now() + 1 });
  expect(stageShown()).toBe(applied);
});

test("told when its records were answered, a card whose move failed goes back at once", async () => {
  const { result, answer, stageShown } = holding(() => Response.json({ message: "No." }, { status: 400 }));

  act(() => result.current.move(card, "stage", wishlist, "Acme"));
  expect(stageShown()).toBe(wishlist);
  await answer();

  await waitFor(() => expect(stageShown()).toBe(applied));
});
