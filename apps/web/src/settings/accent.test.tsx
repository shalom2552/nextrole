import { settingDefinitions } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { applyTheme } from "../theme";
import { AccentSync, applyCachedAccent, swatchColor } from "./accent";

const style = document.documentElement.style;
const white = settingDefinitions.accentColor.swatches.find((swatch) => swatch.value === "white");
const blue = settingDefinitions.accentColor.swatches.find((swatch) => swatch.value === "blue");

let accentColor: string;

beforeEach(() => {
  accentColor = "white";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ accentColor })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  style.removeProperty("--primary-dark");
  style.removeProperty("--primary-light");
  document.documentElement.classList.remove("dark");
});

test("the accent is written once per theme, each from its own value", () => {
  localStorage.setItem("accentColor", "blue");
  applyCachedAccent();
  expect(style.getPropertyValue("--primary-dark")).toBe(blue?.color.dark);
  expect(style.getPropertyValue("--primary-light")).toBe(blue?.color.light);

  localStorage.setItem("accentColor", "white");
  applyCachedAccent();
  expect(style.getPropertyValue("--primary-dark")).toBe(white?.color.dark);
  expect(style.getPropertyValue("--primary-light")).toBe(white?.color.light);
  expect(style.getPropertyValue("--primary")).toBe("");
});

test("a swatch with no light value uses its dark one in light", () => {
  const dark = blue?.color.dark ?? "";
  expect(swatchColor({ value: "blue", label: "", color: { dark } }, "light")).toBe(dark);
});

test("a theme flip writes no accent value", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AccentSync />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(style.getPropertyValue("--primary-light")).toBe(white?.color.light));
  const writes = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty");
  act(() => applyTheme(true));
  act(() => applyTheme(false));
  expect(writes).not.toHaveBeenCalled();
});
