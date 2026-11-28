import { settingDefinitions } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { applyTheme, resolveTheme, systemDarkQuery, type ThemeChoice } from "../theme";
import { useSettings } from "./api";
import { followSystem } from "./follow-system";

const theme = settingDefinitions.theme;
const storageKey = "theme";

const isChoice = (value: string | null): value is ThemeChoice => theme.options.some((option) => option.value === value);

function cachedChoice(): ThemeChoice {
  const stored = storedValue(storageKey);
  return isChoice(stored) ? stored : theme.default;
}

export function ThemeSync() {
  const saved = useSettings().data?.theme;
  const choice = saved ?? cachedChoice();
  useEffect(() => {
    if (saved) storeValue(storageKey, saved);
    return followSystem(systemDarkQuery, choice, (systemDark) => applyTheme(resolveTheme(choice, systemDark) === "dark"));
  }, [choice, saved]);
  return null;
}
