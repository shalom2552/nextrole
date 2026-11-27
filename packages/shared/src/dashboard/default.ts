import type { DashboardLayout } from "./layout.js";
import { defaultPreset } from "./presets.js";

export const defaultDashboard: DashboardLayout = {
  preset: defaultPreset.key,
  widgets: [
    { id: "0190a1b2-0068-7000-8000-000000000001", kind: "followUpsDue", span: 1, options: {} },
    { id: "0190a1b2-0068-7000-8000-000000000002", kind: "waitingOnMe", span: 1, options: {} },
    { id: "0190a1b2-0068-7000-8000-000000000003", kind: "quiet", span: 1, options: {} },
    { id: "0190a1b2-0068-7000-8000-000000000004", kind: "pipeline", span: 2, options: {} },
    { id: "0190a1b2-0068-7000-8000-000000000005", kind: "recentInteractions", span: 1, options: {} },
  ],
};
