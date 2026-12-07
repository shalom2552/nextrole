import { copy, type Dashboard, defaultDashboard, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { failedBecause } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { dashboardPath, useDashboard, useOptionsSave } from "./api";
import { withKnownWidgets } from "./kinds";
import { defaultRead, type FakeDashboardApi, fakeDashboardApi } from "./fake-api";

const first: Widget = { id: testId(1), kind: "followUpsDue", width: 1, home: "main", stack: 0, options: {} };
const second: Widget = { id: testId(2), kind: "quiet", width: 2, home: "main", stack: 0, options: { show: 10 } };
const saved: Dashboard = { ...defaultDashboard, widgets: [first, second] };

let api: FakeDashboardApi;

function serve(stored: Dashboard | null) {
  api = fakeDashboardApi(stored);
  vi.stubGlobal("fetch", api.fetch);
}

beforeEach(() => serve(saved));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>{children}</UndoProvider>
    </QueryClientProvider>
  );
}

async function renderDashboard(id = second.id) {
  const hook = renderHook(() => ({ dashboard: useDashboard(withKnownWidgets), save: useOptionsSave(id) }), { wrapper });
  await waitFor(() => expect(hook.result.current.dashboard.data).toBeDefined());
  return hook;
}

const reads = () => api.fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET").length;

test("with nothing saved, the Dashboard reads as the default", async () => {
  serve(null);
  const { result } = await renderDashboard();

  expect(result.current.dashboard.data).toEqual(defaultRead);
});

test("a settings save sends one options edit, puts the answer in the cache and shows no toast, since the Widget shows it", async () => {
  const { result } = await renderDashboard();
  const shown = [vi.spyOn(toast, "success"), vi.spyOn(toast, "message"), vi.spyOn(toast, "error")];

  await act(() => result.current.save({ show: 5 }));

  expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: second.id, options: { show: 5 } } } }]);
  await waitFor(() => expect(result.current.dashboard.data?.widgets.find((widget) => widget.id === second.id)?.options).toEqual({ show: 5 }));
  for (const spy of shown) expect(spy).not.toHaveBeenCalled();
});

test("a save naming a Widget gone elsewhere toasts why without asking for a reload, and reads the Dashboard again", async () => {
  const { result } = await renderDashboard(testId(9));
  const before = reads();

  await act(() => result.current.save({ show: 5 }));

  expect(await screen.findByText(failedBecause(copy.dashboard.optionsError, copy.dashboard.editGone))).toBeDefined();
  await waitFor(() => expect(reads()).toBe(before + 1));
});

test("the shell's fakes answer the Dashboard as nothing saved, not as an empty list", async () => {
  const entities = fakeEntitiesApi({ records: {}, fallback: answerEmpty });

  for (const answer of [answerEmpty, entities.fetch]) expect(await (await answer(dashboardPath)).json()).toEqual(defaultRead);
});
