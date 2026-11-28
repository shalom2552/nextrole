/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";

const src = join(import.meta.dirname, "..");

const literal =
  /(?<![\w-])(?:(?:p|m|gap|space|inset|top|right|bottom|left|w|h|size|basis|min-w|max-w|min-h|max-h)[xytrblse]?-(?!0(?![.\d]))\d[\d.]*|text-(?:xs|sm|base|lg|xl|[2-9]xl)|rounded(?:-[trbl]{1,2})?-(?:sm|md|lg|xl|[2-9]xl)|font-(?:thin|light|normal|medium|semibold|bold))(?![\w-])/g;

const arbitrary =
  /(?<![\w-])-?(?:[pm][xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|w|h|size|basis|min-w|max-w|min-h|max-h|text|rounded(?:-[trbl]{1,2})?|leading|tracking)-\[\.?\d[^\]]*\]/g;

const allowed: Record<string, readonly string[]> = {
  "components/LineInput.tsx": ["px-2.5", "rounded-lg", "text-base", "text-sm"],
  "components/rich-text/RichTextFrame.tsx": ["text-base"],
  "custom-fields/FieldSheet.tsx": ["mt-0.5"],
  "option-lists/ListsIndex.tsx": ["py-2.5"],
};

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return path === join(src, "components", "ui") ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test("app code styles with tokens, never a literal or arbitrary size, type step, radius or weight", () => {
  const found = sources(src).flatMap((path) => {
    const file = relative(src, path);
    const text = readFileSync(path, "utf8");
    const classes = [...(text.match(literal) ?? []), ...(text.match(arbitrary) ?? [])];
    return classes.filter((name) => !allowed[file]?.includes(name)).map((name) => `${file}: ${name}`);
  });
  expect(found).toEqual([]);
});

const colorLiteral = /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\((?!from\b)/gi;
const colorClass =
  /(?<![\w-])(?:[\w-]+:)*[a-z]+-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)(?![\w-])|(?<![\w-])(?:[\w-]+:)*dark:[\w[!][^\s"'`]*/g;

const ownColors: Record<string, readonly string[]> = {
  "option-lists/fake-api.ts": ["#6b7280", "#ef4444", "#3b82f6"],
};

test("app code takes every color from a token, never a literal, a palette class or a dark: variant", () => {
  const found = sources(src).flatMap((path) => {
    const file = relative(src, path);
    const text = readFileSync(path, "utf8");
    const colors = [...(text.match(colorLiteral) ?? []), ...(text.match(colorClass) ?? [])];
    return colors.filter((name) => !ownColors[file]?.includes(name)).map((name) => `${file}: ${name}`);
  });
  expect(found).toEqual([]);
});

const blackOf: Record<string, string> = { "mask-image": "#000", "--tw-ring-shadow": "#0000" };

test("the stylesheet holds its colors in the light and dark token blocks, apart from the black of masks and empty rings", () => {
  const stylesheet = readFileSync(join(src, "index.css"), "utf8");
  const blocks = [":root", ".dark"].map((selector) => {
    const start = stylesheet.search(new RegExp(`\\n${selector.replace(".", "\\.")} \\{\\n\\s*--background:`));
    return [start, stylesheet.indexOf("\n}\n", start)] as const;
  });
  const outside = blocks.reduceRight((text, [start, end]) => text.slice(0, start) + text.slice(end), stylesheet);
  expect(blocks.every(([start]) => start > 0)).toBe(true);
  const declarations = outside.replace(/\/\*[\s\S]*?\*\//g, "").split(/[;{}]/);
  const stray = declarations.flatMap((declaration) => {
    const property = declaration.split(":")[0]?.trim() ?? "";
    return (declaration.match(colorLiteral) ?? []).filter((found) => found !== blackOf[property]).map((found) => `${property}: ${found}`);
  });
  expect(stray).toEqual([]);
});

test("a row action hidden at rest is hidden by the one rule that also takes away its pointer, so a tap on its spot does nothing", () => {
  const hiddenOtherwise = sources(src).filter((path) => /\brow-(?:idle|rest):opacity-0\b/.test(readFileSync(path, "utf8")));
  expect(hiddenOtherwise.map((path) => relative(src, path))).toEqual([]);
  const unseen = readFileSync(join(src, "index.css"), "utf8").match(/@utility unseen \{([^}]*)\}/)?.[1] ?? "";
  expect(unseen).toMatch(/opacity: 0;/);
  expect(unseen).toMatch(/pointer-events: none;/);
});

test("a type role at the phone body size has a line taller than its letters, so a clipped label keeps its descenders", () => {
  const stylesheet = readFileSync(join(src, "index.css"), "utf8");
  const phone = [...stylesheet.matchAll(/@variant max-md \{([^}]*)\}/g)].map((block) => block[1] ?? "").find((block) => block.includes("--text-step-phone-body")) ?? "";
  const roles = [...phone.matchAll(/--(text-[\w-]+): var\(--text-step-phone-body\);/g)].map((role) => role[1] ?? "");
  expect(roles.length).toBeGreaterThan(0);
  const lineOf = (role: string) => phone.match(new RegExp(`--${role}--line-height: ([^;]+);`))?.[1] ?? stylesheet.match(new RegExp(`--${role}--line-height: ([^;]+);`))?.[1] ?? "";
  const tooTight = roles.filter((role) => {
    const line = lineOf(role);
    const rem = line.match(/^([\d.]+)rem$/)?.[1];
    return rem === undefined ? !(Number(line) >= 1.2) : Number(rem) < 1.25;
  });
  expect(tooTight).toEqual([]);
});
