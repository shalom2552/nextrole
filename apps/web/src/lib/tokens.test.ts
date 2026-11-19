/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";

const src = join(import.meta.dirname, "..");

// A size, space, type step, radius or weight written as a number or a Tailwind step instead of a token from
// `index.css`. Zero, `full` and `px` say no size, so they pass.
const literal =
  /(?<![\w-])(?:(?:p|m|gap|space|inset|top|right|bottom|left|w|h|size|basis|min-w|max-w|min-h|max-h)[xytrblse]?-(?!0(?![.\d]))\d[\d.]*|text-(?:xs|sm|base|lg|xl|[2-9]xl)|rounded(?:-[trbl]{1,2})?-(?:sm|md|lg|xl|[2-9]xl)|font-(?:thin|light|normal|medium|semibold|bold))(?![\w-])/g;

// The same written as an arbitrary value (`h-[38px]`, `text-[0.8rem]`). One built from tokens (`w-[calc(...var())]`)
// starts with a letter and passes.
const arbitrary =
  /(?<![\w-])-?(?:[pm][xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|w|h|size|basis|min-w|max-w|min-h|max-h|text|rounded(?:-[trbl]{1,2})?|leading|tracking)-\[\.?\d[^\]]*\]/g;

// Each of these copies the look of a generated piece it must stay equal to, or nudges one glyph. Fix the cause before
// adding a file here.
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

test("a row action hidden at rest is hidden by the one rule that also takes away its pointer, so a tap on its spot does nothing", () => {
  const hiddenOtherwise = sources(src).filter((path) => /\brow-(?:idle|rest):opacity-0\b/.test(readFileSync(path, "utf8")));
  expect(hiddenOtherwise.map((path) => relative(src, path))).toEqual([]);
  const unseen = readFileSync(join(src, "index.css"), "utf8").match(/@utility unseen \{([^}]*)\}/)?.[1] ?? "";
  expect(unseen).toMatch(/opacity: 0;/);
  expect(unseen).toMatch(/pointer-events: none;/);
});
