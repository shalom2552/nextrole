import { type SelectSetting, settingDefinitions } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { applyTheme, resolveTheme, systemDarkQuery } from "../theme";
import { useSettings } from "./api";

const theme: SelectSetting = settingDefinitions.theme;
const storageKey = "theme";

function followChoice(choice: string) {
  const media = window.matchMedia(systemDarkQuery);
  const apply = () => applyTheme(resolveTheme(choice, media.matches) === "dark");
  apply();
  if (choice !== "system") return undefined;
  media.addEventListener("change", apply);
  return () => media.removeEventListener("change", apply);
}

export function ThemeSync() {
  const saved = useSettings().data?.theme;
  const choice = saved ?? storedValue(storageKey) ?? theme.default;
  useEffect(() => {
    if (saved) storeValue(storageKey, saved);
    return followChoice(choice);
  }, [choice, saved]);
  return null;
}
