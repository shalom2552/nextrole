import { settingDefinitions, type Swatch, type SwatchSetting } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { type Theme, themes } from "../theme";
import { useSettings } from "./api";

const accent: SwatchSetting = settingDefinitions.accentColor;
const storageKey = "accentColor";

export function swatchColor(swatch: Swatch, theme: Theme) {
  return swatch.color[theme] ?? swatch.color.dark;
}

function applyAccent(key: string) {
  const swatch = accent.swatches.find((candidate) => candidate.value === key);
  const style = document.documentElement.style;
  for (const theme of themes) {
    if (swatch) style.setProperty(`--primary-${theme}`, swatchColor(swatch, theme));
    else style.removeProperty(`--primary-${theme}`);
  }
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
