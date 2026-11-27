import {
  applyEdit,
  changeLabel,
  copy,
  type Dashboard,
  dashboardEditLabel,
  defaultDashboard,
  parseDashboardEdit,
  readDashboard,
  refusalStatus,
  type StoredDashboard,
  type Written,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { dashboardPath } from "./api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export const defaultRead: Dashboard = readDashboard(null);

export interface FakeDashboardApi {
  fetch: Mock<Fetch>;
  stored: StoredDashboard | null;
  writes: { method: string; body: unknown }[];
}

export function fakeDashboardApi(stored: StoredDashboard | null = null): FakeDashboardApi {
  let nextChange = 1;
  const change = (label: string) => ({ id: `dashboard-change-${nextChange++}`, label });
  const written = (data: Dashboard, summary: Written<Dashboard>["change"]) => Response.json({ data, change: summary } satisfies Written<Dashboard>);

  const api: FakeDashboardApi = {
    stored,
    writes: [],
    fetch: vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== dashboardPath) return Response.json({ message: copy.common.notFoundError }, { status: 404 });
      const method = init?.method ?? "GET";
      if (method === "GET") return Response.json(readDashboard(api.stored));
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      api.writes.push({ method, body });
      if (method === "DELETE") {
        const had = api.stored !== null;
        api.stored = null;
        return written(defaultRead, had ? change(changeLabel.dashboardReset) : null);
      }
      const parsed = parseDashboardEdit(body);
      if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 });
      const before = api.stored ?? defaultDashboard;
      const result = applyEdit(before, parsed.value);
      if (!result.ok) return Response.json({ message: result.message }, { status: refusalStatus[result.refusal] });
      if (result.value === before) return written(readDashboard(api.stored), null);
      api.stored = result.value;
      return written(readDashboard(api.stored), change(dashboardEditLabel(before, parsed.value)));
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
