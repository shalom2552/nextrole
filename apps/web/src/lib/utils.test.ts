/// <reference types="node" />
import { readFileSync } from "node:fs";
import { cn as bareCn } from "cn";
import { createCn } from "cn/config";
import { expect, test } from "vitest";
import { cn, opacityTokens, radiusTokens, spacingTokens, typeRoles } from "./utils";

const stylesheet = readFileSync(`${import.meta.dirname}/../index.css`, "utf8");
// The app's own tokens: the `@theme static` block. Tailwind's re-tuned scale (`text-sm`) lives in a plain `@theme`.
const tokens = stylesheet.slice(stylesheet.indexOf("@theme static {"), stylesheet.indexOf("\n}\n", stylesheet.indexOf("@theme static {")));

// Theme variable names under a namespace, without sub-properties such as `--text-body--line-height`.
function themeNames(namespace: string): string[] {
  const names = [...tokens.matchAll(new RegExp(`^\\s*--${namespace}-([a-z0-9-]+):`, "gm"))].map((match) => match[1] ?? "");
  return [...new Set(names.filter((name) => !name.includes("--")))].sort();
}

test("the merger knows exactly the type roles, spacing steps and sizes the token stylesheet defines", () => {
  expect([...typeRoles].sort()).toEqual(themeNames("text"));
  expect([...spacingTokens].sort()).toEqual(themeNames("spacing"));
  expect([...radiusTokens].sort()).toEqual(themeNames("radius"));
  expect([...opacityTokens].sort()).toEqual(themeNames("opacity"));
});

test("a type role replaces the size, weight and leading before it", () => {
  expect(cn("font-heading text-base leading-snug font-medium text-muted-foreground", "text-card-title")).toBe(
    "font-heading text-muted-foreground text-card-title",
  );
});

test("a size, weight or leading after a type role refines it", () => {
  expect(cn("text-card-title", "font-bold")).toBe("text-card-title font-bold");
  expect(cn("text-card-title", "text-sm")).toBe("text-sm");
});

test("a type role is not read as a text color", () => {
  expect(cn("text-section-title", "text-muted-foreground")).toBe("text-section-title text-muted-foreground");
});

test("spacing steps and sizes replace the scale value before them", () => {
  expect(cn("gap-5", "gap-fields")).toBe("gap-fields");
  expect(cn("h-12 top-12", "h-bar top-bar")).toBe("h-bar top-bar");
  expect(cn("rounded-xl", "rounded-inset")).toBe("rounded-inset");
  expect(cn("opacity-50", "opacity-idle")).toBe("opacity-idle");
});

test("the default merger keeps both, which is why generated pieces must get the configured one", () => {
  expect(createCn()("text-base font-medium", "text-card-title")).toContain("font-medium");
});

test("the bare `cn` import that generated pieces use is this merger", () => {
  expect(bareCn).toBe(cn);
});
