/// <reference types="node" />
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { copy, defaultDashboard, parseDashboard, type Widget } from "@nextrole/shared";
import { BoxIcon } from "lucide-react";
import { expect, test } from "vitest";
import { testId } from "../option-lists/fake-api";
import { defineWidgetKind, readOptions } from "./kind";
import { shownWidgets, widgetKinds } from "./kinds";

const sample = defineWidgetKind({
  slug: "sampleBox",
  icon: BoxIcon,
  words: { title: "Sample Box", description: "Rows in a box." },
  width: 1,
  several: true,
  rank: 1,
  options: {
    rows: {
      label: "Row Count",
      choices: [
        { value: 3, label: "Three Rows" },
        { value: 6, label: "Six Rows" },
      ],
      default: 3,
    },
    shade: {
      label: "Shade",
      choices: [
        { value: "plain", label: "Plain Shade" },
        { value: "bold", label: "Bold Shade" },
      ],
      default: "plain",
    },
  },
  Body: () => null,
});

const noted = defineWidgetKind({
  slug: "notedBox",
  icon: BoxIcon,
  words: { title: "Noted Box", description: "A line it keeps." },
  width: 1,
  several: true,
  rank: 1,
  options: { note: { read: (stored: unknown) => (typeof stored === "string" ? stored : null) } },
  Body: () => null,
});

const widget = (id: number, kind: string, options: Record<string, unknown> = {}): Widget => ({ id: testId(id), kind, width: 1, home: "main", stack: 0, options });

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

test("an option the body edits is read by its own reader, missing or not", () => {
  expect(readOptions(noted, { note: "Call back" })).toEqual({ note: "Call back" });
  expect(readOptions(noted, { note: 7 })).toEqual({ note: null });
  expect(readOptions(noted, {})).toEqual({ note: null });
});

test("Widgets that show one name are told apart by a number from the second on, skipping a number another name holds", () => {
  const { nth } = copy.dashboard;
  const { title } = copy.dashboard.kinds.stickyNote;
  const notes = { ideas: testId(21), lower: testId(22), taken: testId(23) };
  const names = new Map([
    [notes.ideas, "Ideas"],
    [notes.lower, "ideas"],
    [notes.taken, nth(title, 2)],
  ]);
  const note = (id: number, options: Record<string, unknown> = {}) => widget(id, "stickyNote", options);
  const widgets = [note(1), note(2, { note: notes.ideas }), note(3), note(4, { note: notes.lower }), note(5, { note: notes.taken }), note(6), widget(7, "sampleBox")];

  expect(shownWidgets(widgets, [...widgetKinds, sample], names).map((shown) => shown.title)).toEqual([
    title,
    "Ideas",
    nth(title, 3),
    nth("ideas", 2),
    nth(title, 2),
    nth(title, 4),
    sample.words.title,
  ]);
});

test("a Saved View is named by its view, through the same numbering, and the kind's title stands in for a view no one knows", () => {
  const views = [testId(11), testId(12)];
  const saved = (id: number, view: string | null) => widget(id, "savedView", { view, show: 5 });
  const widgets = [saved(1, views[0] as string), saved(2, views[0] as string), saved(3, views[1] as string), saved(4, null)];
  const names = new Map([[views[0] as string, "Active"]]);
  const { title } = copy.dashboard.kinds.savedView;

  expect(shownWidgets(widgets, widgetKinds, names).map((shown) => shown.title)).toEqual(["Active", copy.dashboard.nth("Active", 2), title, copy.dashboard.nth(title, 2)]);
});

test("every kind file has a slug the api takes, once, and its words from the catalog", () => {
  const slugs = widgetKinds.map((kind) => kind.slug);
  const words: Readonly<Record<string, unknown>> = copy.dashboard.kinds;

  const placed = widgetKinds.map((kind, at): Widget => ({ id: testId(at + 1), kind: kind.slug, width: kind.width, home: "main", stack: 0, options: {} }));
  expect(parseDashboard({ ...defaultDashboard, widgets: placed }).ok).toBe(true);
  expect(new Set(slugs).size).toBe(slugs.length);
  expect(widgetKinds.every((kind) => kind.words === words[kind.slug])).toBe(true);
});

test("every kind the default layout names has a kind file", () => {
  const slugs = new Set(widgetKinds.map((kind) => kind.slug));

  expect(defaultDashboard.widgets.filter((widget) => !slugs.has(widget.kind))).toEqual([]);
  expect(shownWidgets(defaultDashboard.widgets)).toHaveLength(defaultDashboard.widgets.length);
});

test("a test file beside the kinds is not taken as a kind", () => {
  const files = readdirSync(join(import.meta.dirname, "kinds")).filter((name) => name.endsWith(".tsx"));
  const kindFiles = files.filter((name) => !name.endsWith(".test.tsx"));

  expect(files.length).toBeGreaterThan(kindFiles.length);
  expect(widgetKinds).toHaveLength(kindFiles.length);
  expect(widgetKinds.every((kind) => typeof kind?.slug === "string")).toBe(true);
});
