import { changeLabel, copy, type DashboardEdit, type StoredDashboard, type Widget } from "@nextrole/shared";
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
import { dashboardPath, useDashboard, useDashboardEdit, useResetDashboard } from "./api";
import { defaultRead, type FakeDashboardApi, fakeDashboardApi } from "./fake-api";

const first: Widget = { id: testId(1), kind: "needsYou", span: 1, options: {} };
const second: Widget = { id: testId(2), kind: "needsYou", span: 2, options: { kinds: "quiet" } };
const saved: StoredDashboard = { preset: "threeEven", widgets: [first, second] };

let api: FakeDashboardApi;

function serve(stored: StoredDashboard | null) {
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

async function renderDashboard() {
  const hook = renderHook(() => ({ dashboard: useDashboard(), edit: useDashboardEdit(), reset: useResetDashboard() }), { wrapper });
  await waitFor(() => expect(hook.result.current.dashboard.data).toBeDefined());
  return hook;
}

function spyToasts() {
  return [vi.spyOn(toast, "success"), vi.spyOn(toast, "message"), vi.spyOn(toast, "error")];
}

const reads = () => api.fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET").length;

test("with nothing saved, the Dashboard reads as the default", async () => {
  serve(null);
  const { result } = await renderDashboard();

  expect(result.current.dashboard.data).toEqual(defaultRead);
});

test("removing a Widget puts the answer in the cache and offers Undo on a toast that names it as its header does", async () => {
  const { result } = await renderDashboard();

  await act(() => result.current.edit.mutateAsync({ remove: second.id }));

  await waitFor(() => expect(result.current.dashboard.data?.widgets.map((widget) => widget.id)).toEqual([first.id]));
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
  expect(screen.getByText(copy.dashboard.changes.removed(copy.dashboard.kinds.needsYou.types.quiet))).toBeDefined();
});

test("moving, resizing, adding, changing settings and setting a preset show no toast, since the grid shows each", async () => {
  const { result } = await renderDashboard();
  const shown = spyToasts();
  const edits: DashboardEdit[] = [
    { move: { id: second.id, to: first.id } },
    { resize: { id: first.id, span: 3 } },
    { add: { kind: "needsYou", span: 1, options: {} } },
    { options: { id: first.id, options: { show: 5 } } },
    { preset: "wideCenter" },
  ];

  for (const edit of edits) await act(() => result.current.edit.mutateAsync(edit));

  expect(api.writes).toHaveLength(edits.length);
  await waitFor(() => expect(result.current.dashboard.data?.preset).toBe("wideCenter"));
  expect(result.current.dashboard.data?.widgets.slice(0, 2).map((widget) => widget.id)).toEqual([second.id, first.id]);
  for (const spy of shown) expect(spy).not.toHaveBeenCalled();
});

test("an edit naming a Widget gone elsewhere toasts why without asking for a reload, and reads the Dashboard again", async () => {
  const { result } = await renderDashboard();
  const before = reads();

  act(() => result.current.edit.mutate({ remove: testId(9) }));

  expect(await screen.findByText(failedBecause(copy.dashboard.editError, copy.dashboard.editGone))).toBeDefined();
  await waitFor(() => expect(reads()).toBe(before + 1));
});

test("a Widget keeps the width asked for, so a Large one on two columns is Large again on three", async () => {
  serve({ preset: "twoEven", widgets: [first] });
  const { result } = await renderDashboard();

  await act(() => result.current.edit.mutateAsync({ add: { kind: "needsYou", span: 3, options: {} } }));
  await act(() => result.current.edit.mutateAsync({ preset: "threeEven" }));

  await waitFor(() => expect(result.current.dashboard.data?.widgets.at(-1)?.span).toBe(3));
});

test("reset brings back the default with Undo on its toast", async () => {
  const { result } = await renderDashboard();

  await act(() => result.current.reset.mutateAsync());

  await waitFor(() => expect(result.current.dashboard.data).toEqual(defaultRead));
  expect(await screen.findByText(changeLabel.dashboardReset)).toBeDefined();
  expect(screen.getByRole("button", { name: copy.app.undo.button })).toBeDefined();
});

test("a reset with nothing saved shows nothing", async () => {
  serve(null);
  const { result } = await renderDashboard();
  const shown = spyToasts();

  await act(() => result.current.reset.mutateAsync());

  for (const spy of shown) expect(spy).not.toHaveBeenCalled();
});

test("the shell's fakes answer the Dashboard as nothing saved, not as an empty list", async () => {
  const entities = fakeEntitiesApi({ records: {}, fallback: answerEmpty });

  for (const answer of [answerEmpty, entities.fetch]) expect(await (await answer(dashboardPath)).json()).toEqual(defaultRead);
});
