/// <reference types="node" />
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { copy, isWidgetKind, type Widget } from "@nextrole/shared";
import { BoxIcon } from "lucide-react";
import { expect, test } from "vitest";
import { testId } from "../option-lists/fake-api";
import { defineWidgetKind, readOptions, widgetTitle } from "./kind";
import { shownWidgets, widgetKinds } from "./kinds";

const sample = defineWidgetKind({
  slug: "sampleBox",
  icon: BoxIcon,
  words: { title: "Sample Box", description: "Rows in a box." },
  span: 1,
  several: true,
  options: {
    rows: { label: "Row Count", choices: [{ value: 3, label: "Three Rows" }, { value: 6, label: "Six Rows" }], default: 3 },
    shade: { label: "Shade", choices: [{ value: "plain", label: "Plain Shade" }, { value: "bold", label: "Bold Shade" }], default: "plain" },
  },
  title: ({ shade }) => (shade === "bold" ? "Bold Box" : "Sample Box"),
  Body: () => null,
});

const widget = (id: number, kind: string, options: Record<string, unknown> = {}): Widget => ({ id: testId(id), kind, span: 1, options });

test("a Widget whose kind no file knows is left out, and the rest keep their order", () => {
  const widgets = [widget(1, "sampleBox"), widget(2, "goneKind"), widget(3, "sampleBox")];

  expect(shownWidgets(widgets, [sample]).map(({ widget }) => widget.id)).toEqual([testId(1), testId(3)]);
  expect(shownWidgets(widgets, [sample])[0]?.kind).toBe(sample);
});

test("an option missing or unreadable reads as its default, and the stored options stay as they were", () => {
  const stored = { rows: "lots", other: true };

  expect(readOptions(sample, stored)).toEqual({ rows: 3, shade: "plain" });
  expect(stored).toEqual({ rows: "lots", other: true });
  expect(readOptions(sample, { rows: 6, shade: "bold" })).toEqual({ rows: 6, shade: "bold" });
});

test("a value that only looks like a choice is unreadable", () => {
  expect(readOptions(sample, { rows: "6" }).rows).toBe(3);
});

test("a title follows an option where the kind says so, else it is the kind's own", () => {
  expect(widgetTitle(sample, readOptions(sample, { shade: "bold" }))).toBe("Bold Box");
  expect(widgetTitle(sample, readOptions(sample, {}))).toBe("Sample Box");
  expect(widgetTitle({ ...sample, title: undefined }, readOptions(sample, { shade: "bold" }))).toBe("Sample Box");
});

test("every kind file has a slug the api takes, once, and its words from the catalog", () => {
  const slugs = widgetKinds.map((kind) => kind.slug);
  const words: Readonly<Record<string, unknown>> = copy.dashboard.kinds;

  expect(slugs.every(isWidgetKind)).toBe(true);
  expect(new Set(slugs).size).toBe(slugs.length);
  expect(widgetKinds.every((kind) => kind.words === words[kind.slug])).toBe(true);
});

test("a test file beside the kinds is not taken as a kind", () => {
  const files = readdirSync(join(import.meta.dirname, "kinds")).filter((name) => name.endsWith(".tsx"));
  const kindFiles = files.filter((name) => !name.endsWith(".test.tsx"));

  expect(files.length).toBeGreaterThan(kindFiles.length);
  expect(widgetKinds).toHaveLength(kindFiles.length);
  expect(widgetKinds.every((kind) => typeof kind?.slug === "string")).toBe(true);
});
