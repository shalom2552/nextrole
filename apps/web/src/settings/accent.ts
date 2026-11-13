import { settingDefinitions, type SwatchSetting } from "@jobtracker/shared";
import { useEffect } from "react";
import { documentTheme } from "../theme";
import { useSettings } from "./api";

const accent: SwatchSetting = settingDefinitions.accentColor;
const storageKey = "accentColor";

export function applyAccent(key: string) {
  const color = accent.swatches.find((swatch) => swatch.value === key)?.color[documentTheme()];
  const style = document.documentElement.style;
  if (color) style.setProperty("--primary", color);
  else style.removeProperty("--primary");
}

// Run before the first render, so the app never paints in the default accent while settings load.
export function applyCachedAccent() {
  applyAccent(localStorage.getItem(storageKey) ?? accent.default);
}

export function AccentSync() {
  const key = useSettings().data?.accentColor;
  useEffect(() => {
    if (!key) return;
    localStorage.setItem(storageKey, key);
    applyAccent(key);
  }, [key]);
  return null;
}
