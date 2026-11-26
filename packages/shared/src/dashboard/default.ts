import type { DashboardLayout } from "./layout.js";
import { defaultPreset } from "./presets.js";

export const defaultDashboard: DashboardLayout = {
  preset: defaultPreset.key,
  widgets: [{ id: "0190a1b2-0068-7000-8000-000000000001", kind: "needsYou", span: 1, options: {} }],
};
