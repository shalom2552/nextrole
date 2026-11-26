import { dashboard } from "../copy/dashboard.js";

export interface DashboardPreset<Key extends string = string> {
  key: Key;
  name: string;
  columns: readonly number[];
}

const preset = <Key extends keyof typeof dashboard.presets>(key: Key, columns: readonly number[]): DashboardPreset<Key> => ({
  key,
  name: dashboard.presets[key],
  columns,
});

export const dashboardPresets = [
  preset("threeEven", [1, 1, 1]),
  preset("wideCenter", [1, 2, 1]),
  preset("wideLeft", [2, 1]),
  preset("wideRight", [1, 2]),
  preset("twoEven", [1, 1]),
] as const;

export type PresetKey = (typeof dashboardPresets)[number]["key"];

export const [defaultPreset] = dashboardPresets;

export function isPresetKey(value: unknown): value is PresetKey {
  return dashboardPresets.some((preset) => preset.key === value);
}

export function presetOf(key: unknown): DashboardPreset<PresetKey> {
  return dashboardPresets.find((preset) => preset.key === key) ?? defaultPreset;
}
