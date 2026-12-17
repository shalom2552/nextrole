import { changeLabel, copy, type Dashboard, parseDashboard, parseOptionsEdit, readDashboard, refusalStatus, sameDashboard, setWidgetOptions, widgetOptionsLabel, type Written } from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { dashboardPath } from "./api";
import type { CardMenu } from "./board/WidgetCard";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export const defaultRead: Dashboard = readDashboard(null);

export interface FakeDashboardApi {
  fetch: Mock<Fetch>;
  stored: Dashboard | null;
  writes: { method: string; body: unknown }[];
}

export function fakeDashboardApi(stored: Dashboard | null = null): FakeDashboardApi {
  let nextChange = 1;
  const change = (label: string) => ({ id: `dashboard-change-${nextChange++}`, label });
  const written = (data: Dashboard, summary: Written<Dashboard>["change"]) => Response.json({ data, change: summary } satisfies Written<Dashboard>);
  const refused = (message: string, status: number) => Response.json({ message }, { status });

  const api: FakeDashboardApi = {
    stored,
    writes: [],
    fetch: vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== dashboardPath) return refused(copy.common.notFoundError, 404);
      const method = init?.method ?? "GET";
      const before = readDashboard(api.stored);
      if (method === "GET") return Response.json(before);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      api.writes.push({ method, body });
      if (method === "PUT") {
        const parsed = parseDashboard(body);
        if (!parsed.ok) return refused(parsed.message, refusalStatus.invalid);
        if (sameDashboard(parsed.value, before)) return written(before, null);
        api.stored = parsed.value;
        return written(parsed.value, change(changeLabel.dashboardSaved));
      }
      const parsed = parseOptionsEdit(body);
      if (!parsed.ok) return refused(parsed.message, refusalStatus.invalid);
      const result = setWidgetOptions(before, parsed.value.id, parsed.value.options);
      if (!result.ok) return refused(result.message, refusalStatus[result.refusal]);
      if (result.value === before) return written(before, null);
      api.stored = result.value;
      return written(result.value, change(widgetOptionsLabel(before, parsed.value)));
    }),
  };
  return api;
}

const rowsToken = "--container-widget-rows";

export function drawWidgetsWide(width = 600): () => void {
  const root = document.documentElement.style;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  root.setProperty(rowsToken, "30rem");
  root.fontSize = "16px";
  return () => {
    root.removeProperty(rowsToken);
    root.removeProperty("font-size");
  };
}

export const soleCard: CardMenu = { width: 1, columns: 1, setWidth: vi.fn(), remove: vi.fn() };
