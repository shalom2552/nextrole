import { settingDefinitions, type Swatch, type SwatchSetting } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { documentTheme } from "../theme";
import { useSettings } from "./api";

const accent: SwatchSetting = settingDefinitions.accentColor;
const storageKey = "accentColor";

export function swatchColor(swatch: Swatch) {
  return swatch.color[documentTheme()] ?? swatch.color.dark;
}

function applyAccent(key: string) {
  const swatch = accent.swatches.find((candidate) => candidate.value === key);
  const color = swatch && swatchColor(swatch);
  const style = document.documentElement.style;
  if (color) style.setProperty("--primary", color);
  else style.removeProperty("--primary");
}

export function applyCachedAccent() {
  applyAccent(storedValue(storageKey) ?? accent.default);
}

export function AccentSync() {
  const key = useSettings().data?.accentColor;
  useEffect(() => {
    if (!key) return;
    storeValue(storageKey, key);
    applyAccent(key);
  }, [key]);
  return null;
}
