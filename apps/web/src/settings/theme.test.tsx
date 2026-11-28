import { copy, settingDefinitions } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { answerEmpty } from "../notifications/fake-api";
import { showMessageToast } from "../undo/undo";

const startWidth = window.innerWidth;

function fakeApi(theme: string, { patchStatus = 200, held = false }: { patchStatus?: number; held?: boolean } = {}) {
  const state: Record<string, unknown> = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme };
  const patches: unknown[] = [];
  const waiting: ((status: number) => void)[] = [];
  const answer = (patch: object, status: number) => {
    if (status !== 200) return Response.json({ message: "down" }, { status });
    Object.assign(state, patch);
    return Response.json({ data: { ...state }, change: { id: `c${patches.length}`, label: "Changed Theme" } });
  };
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/settings" && method === "GET") return Response.json(state);
    if (url === "/api/settings" && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      patches.push(patch);
      if (!held) return answer(patch, patchStatus);
      return new Promise<Response>((resolve) => waiting.push((status) => resolve(answer(patch, status))));
    }
    return answerEmpty(url);
  });
  vi.stubGlobal("fetch", fetch);
  return {
    patches,
    answerNext: (status = 200) => act(async () => waiting.shift()?.(status)),
  };
}

async function themeGroup() {
  window.history.replaceState(null, "", "/settings/general");
  window.innerWidth = 1440;
  render(<App />);
  return screen.findByRole("radiogroup", { name: copy.app.settings.theme.label });
}

const shown = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

afterEach(() => {
  window.innerWidth = startWidth;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.classList.add("dark");
});

test("the Theme control in Settings flips the theme before the server answers", async () => {
  const api = fakeApi("dark", { held: true });
  const group = await themeGroup();

  fireEvent.click(within(group).getByRole("radio", { name: copy.app.settings.theme.light }));

  await waitFor(() => expect(shown()).toBe("light"));
  expect(api.patches).toEqual([{ theme: "light" }]);
  await api.answerNext();
  expect(shown()).toBe("light");
});

test("toasts take the theme that shows", async () => {
  fakeApi("dark");
  const group = await themeGroup();

  fireEvent.click(within(group).getByRole("radio", { name: copy.app.settings.theme.light }));
  await waitFor(() => expect(shown()).toBe("light"));
  showMessageToast("Saved");

  await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")?.getAttribute("data-sonner-theme")).toBe("light"));
});
