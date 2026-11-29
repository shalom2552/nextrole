import { notificationSettingKeys, settingDefinitions, type SettingsPatch } from "@nextrole/shared";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { entitiesKey, notificationsKey } from "../api/keys";
import { createQueryClient } from "../api/query-client";
import { useUpdateSettings } from "./api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const update: { save?: (patch: SettingsPatch) => Promise<unknown> } = {};

function Screen({ reads }: { reads: () => Promise<unknown[]> }) {
  useQuery({ queryKey: [...entitiesKey, "contacts"], queryFn: reads });
  update.save = useUpdateSettings().mutateAsync;
  return null;
}

function renderWithAList() {
  const state = { accentColor: "white", stageGraceMinutes: 5, quietDays: 7 };
  const reads = vi.fn(async () => []);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      Object.assign(state, JSON.parse(String(init?.body ?? "{}")));
      return Response.json({ data: state, change: { id: "c1", label: "Changed" } });
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Screen reads={reads} />
    </QueryClientProvider>,
  );
  return { reads, save: (patch: SettingsPatch) => act(() => update.save?.(patch)) };
}

test("changing Quiet After reads the records on screen again, since their Waiting state follows it", async () => {
  const { reads, save } = renderWithAList();
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

  await save({ quietDays: 10 });

  await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
});

test("changing a setting records do not follow leaves them as read", async () => {
  const { reads, save } = renderWithAList();
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

  await save({ stageGraceMinutes: 10 });

  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(reads).toHaveBeenCalledTimes(1);
});

function NotificationsScreen({ reads }: { reads: () => Promise<unknown[]> }) {
  useQuery({ queryKey: notificationsKey, queryFn: reads });
  update.save = useUpdateSettings().mutateAsync;
  return null;
}

test("changing any reminder setting or Quiet After reads the Notifications again, and nothing else does", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => Response.json({ data: JSON.parse(String(init?.body ?? "{}")), change: { id: "c1", label: "Changed" } })),
  );
  const reads = vi.fn(async () => []);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <NotificationsScreen reads={reads} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

  await act(() => update.save?.({ stageGraceMinutes: 10 }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(reads).toHaveBeenCalledTimes(1);

  const keys = [...notificationSettingKeys, "quietDays" as const];
  for (const [index, key] of keys.entries()) {
    await act(() => update.save?.({ [key]: settingDefinitions[key].default }));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(index + 2));
  }
});
