import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

export const themes: readonly Theme[] = ["dark", "light"];

export const systemDarkQuery = "(prefers-color-scheme: dark)";

export function resolveTheme(choice: string | null, systemDark: boolean): Theme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice === "light" ? "light" : "dark";
}

export function documentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDocumentTheme() {
  return useSyncExternalStore(subscribe, documentTheme);
}

function setMetas(theme: Theme) {
  const scheme = document.head.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (scheme) scheme.content = theme;
  const bar = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const color = bar?.dataset[theme];
  if (bar && color) bar.content = color;
}

export function applyTheme(dark: boolean) {
  const root = document.documentElement;
  if (root.classList.contains("dark") !== dark) {
    root.dataset.themeSwitching = "";
    root.classList.toggle("dark", dark);
    root.getBoundingClientRect();
    delete root.dataset.themeSwitching;
  }
  setMetas(dark ? "dark" : "light");
  for (const listener of listeners) listener();
}
