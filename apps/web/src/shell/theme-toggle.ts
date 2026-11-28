import { copy } from "@nextrole/shared";
import { MoonIcon, SunIcon } from "lucide-react";
import { useUpdateSettings } from "../settings/api";
import { type Theme, useDocumentTheme } from "../theme";
import { showErrorToast } from "../undo/undo";

const icons = { dark: MoonIcon, light: SunIcon };

export function useThemeToggle() {
  const target: Theme = useDocumentTheme() === "dark" ? "light" : "dark";
  const update = useUpdateSettings();
  return {
    label: copy.app.nav.switchTheme[target],
    icon: icons[target],
    toggle: () => update.mutateAsync({ theme: target }).catch((error: unknown) => showErrorToast(error, copy.app.nav.switchTheme.error)),
  };
}
