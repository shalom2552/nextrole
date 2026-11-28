import { copy } from "@nextrole/shared";
import { useUpdateSettings } from "../settings/api";
import { type Theme, themeIcons, useDocumentTheme } from "../theme";
import { showErrorToast } from "../undo/undo";

export function useThemeToggle() {
  const target: Theme = useDocumentTheme() === "dark" ? "light" : "dark";
  const update = useUpdateSettings();
  return {
    label: copy.app.nav.switchTheme[target],
    icon: themeIcons[target],
    toggle: () => update.mutateAsync({ theme: target }).catch((error: unknown) => showErrorToast(error, copy.app.nav.switchTheme.error)),
  };
}
