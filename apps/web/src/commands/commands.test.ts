import { applicationType, blockType, contactType, copy, defineEntityType, interactionType, noteType, organizationType } from "@nextrole/shared";
import { RocketIcon } from "lucide-react";
import { expect, test } from "vitest";
import { entityNavItems } from "../entities/parts";
import { appNav } from "../router";
import { appCommands, type Command, commandsFor, togglePrefix } from "./commands";
import { chordParts } from "@/lib/chord";

const goTo = copy.common.goTo;

test("every Workspace page and every entity list has a key", () => {
  const keyed = appCommands(appNav()).flatMap((command) => (command.group === "goTo" && command.chord ? [[command.label, command.chord.key]] : []));

  expect(Object.fromEntries(keyed)).toEqual({
    [goTo(copy.app.nav.dashboard)]: "d",
    [goTo(copy.app.nav.planner)]: "e",
    [goTo(copy.app.nav.calendar)]: "w",
    [goTo(copy.app.nav.pipeline)]: "p",
    [goTo(copy.app.nav.docs)]: "f",
    [goTo(copy.app.nav.stats)]: "s",
    [goTo(copy.app.nav.projects)]: "j",
    [goTo(organizationType.labels.title.many)]: "o",
    [goTo(contactType.labels.title.many)]: "c",
    [goTo(applicationType.labels.title.many)]: "a",
    [goTo(interactionType.labels.title.many)]: "i",
    [goTo(noteType.labels.title.many)]: "n",
    [goTo(copy.app.nav.settings)]: ",",
    [goTo(copy.app.settings.keyboardShortcuts)]: "?",
  });
});

test("no two commands share a key, while keys that act only in their own place may", () => {
  const keyOf = (command: Command) => (command.chord ? [chordParts(command.chord, false).join(" ")] : []);
  const commands = appCommands(appNav());
  const runKeys = commands.flatMap((command) => (command.run ? keyOf(command) : []));
  const ownPlaceKeys = commands.flatMap((command) => (command.listed ? keyOf(command) : []));

  expect(runKeys.filter((key, index) => runKeys.indexOf(key) !== index)).toEqual([]);
  expect(ownPlaceKeys.filter((key) => runKeys.includes(key))).toEqual([]);
});

test("a type added to the registry gets a New row and a Go To row", () => {
  const venture = defineEntityType({
    slug: "ventures",
    labels: { title: { one: "Venture", many: "Ventures" }, sentence: { one: "venture", many: "ventures" } },
    titleField: "name",
    fields: [{ key: "name", label: "Name", kind: "text" }],
    searchable: ["name"],
    recordPage: { facts: [] },
    capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  });
  const types = [venture];
  const parts = { ventures: { icon: RocketIcon, shortcut: "v" } };

  const commands = commandsFor(appNav({ records: entityNavItems(types, parts), library: [] }), types, parts);

  expect(commands.find((command) => command.label === copy.records.page.new(venture.labels))?.run).toEqual({ to: "/ventures/new" });
  expect(commands.find((command) => command.label === goTo("Ventures"))).toMatchObject({ chord: { key: "v" }, run: { to: "/ventures" } });
});

test("a type with its own pages gets no New row, so Blocks are made only on the Calendar", () => {
  const ids = appCommands(appNav()).map((command) => command.id);

  expect(ids).not.toContain(`new:${blockType.slug}`);
  expect(ids).toContain(`new:${noteType.slug}`);
});

test("every section has its own row, the one a page lands on too", () => {
  const labels = appCommands(appNav()).map((command) => command.label);
  const inPage = (page: string, section: string) => goTo(copy.common.sectionOf(page, section));

  expect(labels).toContain(inPage(copy.app.nav.settings, copy.app.settings.notifications.title));
  expect(labels).toContain(inPage(copy.app.nav.fields, copy.optionLists.sections.lists));
  expect(labels).toContain(inPage(copy.app.nav.settings, copy.app.settings.general));
  expect(labels).toContain(inPage(copy.app.nav.settings, copy.app.settings.calendar.title));
  expect(labels).toContain(inPage(copy.app.nav.fields, copy.optionLists.sections.fields));
});

test("New Interaction fills in the Contact, Application or Organization it starts from, and nothing from a Note", () => {
  const run = appCommands(appNav()).find((command) => command.label === copy.records.page.new(interactionType.labels))?.run;
  if (!run || !("to" in run)) throw new Error("no New Interaction row");

  expect(run.from?.({ type: "contacts", id: "c1" })).toEqual({ contacts: "c1" });
  expect(run.from?.({ type: "applications", id: "a1" })).toEqual({ applications: "a1" });
  expect(run.from?.({ type: "organizations", id: "o1" })).toEqual({ organizations: "o1" });
  expect(run.from?.({ type: "notes", id: "n1" })).toBeUndefined();
});

test("a prefix goes in front of the text, swaps the one there, keeping the rest, and comes off when it is already there", () => {
  const { goTo, actions } = copy.app.commands.prefixes;
  expect(togglePrefix("hal", goTo)).toBe(`${goTo} hal`);
  expect(togglePrefix("", goTo)).toBe(`${goTo} `);
  expect(togglePrefix(`${actions}theme dark`, goTo)).toBe(`${goTo} theme dark`);
  expect(togglePrefix(`  ${goTo.toUpperCase()} hal`, goTo)).toBe("hal");
});
