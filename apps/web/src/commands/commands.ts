import { contactType, copy, type EntityParts, type EntityType, entityTypes, namedByText, noteType, searchTypes, type Settings, settingDefinitions, stagesList } from "@nextrole/shared";
import { ArrowDownIcon, ArrowUpIcon, BellIcon, CornerDownLeftIcon, type LucideIcon, PanelLeftIcon, PencilIcon, Redo2Icon, SearchIcon, SunMoonIcon, Undo2Icon, XIcon } from "lucide-react";
import { type PrefillFrom, type WebEntityPart, webEntityParts } from "../entities/parts";
import { newLabel, newPath } from "../entities/paths";
import { reminderIcon } from "../notifications/look";
import { landingPath, type Nav, navItems } from "../shell/nav";
import { themeIcons } from "../theme";
import type { Chord } from "@/lib/chord";
import { menuChord, menuKeys, ownChords, singleKey } from "./keys";

const words = copy.app.commands;

export const commandGroups = [
  { id: "new", heading: words.groups.new, prefix: words.prefixes.new, lists: words.lists.new, example: { typed: words.examples.new, finds: newLabel(contactType) } },
  {
    id: "goTo",
    heading: words.groups.goTo,
    prefix: words.prefixes.goTo,
    lists: words.lists.goTo,
    example: { typed: words.examples.goTo, finds: copy.common.goTo(copy.common.sectionOf(copy.app.nav.settings, copy.app.settings.profile.title)) },
  },
  {
    id: "actions",
    heading: words.groups.actions,
    prefix: words.prefixes.actions,
    lists: words.lists.actions,
    example: { typed: words.examples.actions, finds: words.setTheme(copy.app.settings.theme.dark) },
  },
] as const;

export type CommandGroup = (typeof commandGroups)[number]["id"];

export type SearchScope = { kind: "commands"; group: CommandGroup } | { kind: "records"; type: EntityType } | { kind: "lists" } | { kind: "views" };

interface SearchPrefix {
  prefix: string;
  label: string;
  scope: SearchScope;
  example?: { typed: string; finds: string };
}

export const typePrefixes = searchTypes.flatMap((type) => {
  const prefix = words.typePrefixes[type.slug];
  return prefix === undefined ? [] : [{ prefix, type }];
});

export const searchPrefixes: readonly SearchPrefix[] = [
  ...commandGroups.map(({ id, prefix, lists, example }): SearchPrefix => ({ prefix, label: lists, scope: { kind: "commands", group: id }, example })),
  { prefix: words.prefixes.lists, label: words.lists.lists, scope: { kind: "lists" }, example: { typed: words.examples.lists, finds: stagesList.title } },
  { prefix: words.prefixes.views, label: words.lists.views, scope: { kind: "views" } },
  ...typePrefixes.map(({ prefix, type }): SearchPrefix => ({ prefix, label: words.only(type.labels.title.many), scope: { kind: "records", type } })),
];

function prefixOf(typed: string) {
  const lower = typed.trimStart().toLowerCase();
  return searchPrefixes.find(({ prefix }) => lower.startsWith(prefix));
}

const afterPrefix = (typed: string, prefix: string) => typed.trimStart().slice(prefix.length).trimStart();

export function readPrefix(typed: string): { prefix?: string; scope?: SearchScope; term: string } {
  const found = prefixOf(typed);
  return found ? { prefix: found.prefix, scope: found.scope, term: afterPrefix(typed, found.prefix).trimEnd() } : { term: typed.trim() };
}

export function togglePrefix(typed: string, prefix: string): string {
  const found = prefixOf(typed)?.prefix;
  const rest = found ? afterPrefix(typed, found) : typed.trimStart();
  return found === prefix ? rest : `${prefix} ${rest}`;
}

export interface CommandContext {
  switchTheme: () => void;
  setTheme: (theme: Settings["theme"]) => void;
  undo: () => void;
  redo: () => void;
  editDashboard: () => void;
  openNotifications: () => void;
}

export type CommandRun = { to: string; hash?: string; from?: PrefillFrom; search?: (today: string) => Record<string, string> } | { act: (context: CommandContext) => void };

interface CommandBase {
  id: string;
  group: CommandGroup;
  label: string;
  icon: LucideIcon;
  chord?: Chord;
  named?: { field: string; thing: string };
}

export type Command = CommandBase & ({ run: CommandRun; heard?: "own"; listed?: never } | { listed: "keys"; chord: Chord; run?: never; heard?: never });

function goToCommands(nav: Nav): Command[] {
  return navItems(nav).flatMap((item) => [
    { id: `goTo:${item.path}`, group: "goTo", label: copy.common.goTo(item.label), icon: item.icon, chord: singleKey(item.shortcut), run: { to: landingPath(item) } },
    ...(item.sections ?? []).flatMap(({ search, ...section }): Command[] => [
      {
        id: `goTo:${section.to}${search ? `?${new URLSearchParams(search)}` : ""}`,
        group: "goTo",
        label: copy.common.goTo(copy.common.sectionOf(item.label, section.label)),
        icon: section.icon ?? item.icon,
        chord: singleKey(section.shortcut),
        run: { to: section.to, ...(search && { search: () => search }) },
      },
      ...(section.parts ?? []).map(
        (part): Command => ({
          id: `goTo:${section.to}#${part.id}`,
          group: "goTo",
          label: copy.common.goTo(part.label),
          icon: part.icon,
          chord: singleKey(part.shortcut),
          run: { to: section.to, hash: part.id },
        }),
      ),
    ]),
  ]);
}

const openNotifications: Command = { id: "openNotifications", group: "goTo", label: words.openNotifications, icon: BellIcon, run: { act: (context) => context.openNotifications() } };

function newCommands<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): Command[] {
  return [
    ...types
      .filter((type) => !parts[type.slug].ownPages)
      .map((type): Command => {
        const part = parts[type.slug];
        const named = namedByText(type) ? { named: { field: type.titleField, thing: type.labels.title.one } } : {};
        return { id: `new:${type.slug}`, group: "new", label: newLabel(type), icon: part.icon, chord: singleKey(part.newShortcut), run: { to: newPath(type), from: part.newFrom }, ...named };
      }),
    {
      id: "new:reminder",
      group: "new",
      label: copy.records.page.new(copy.terms.reminder),
      icon: reminderIcon,
      run: { to: newPath(noteType), search: (today) => ({ reminder: today }) },
    },
  ];
}

const actionCommands: readonly Command[] = [
  { id: "menu", group: "actions", label: words.title, icon: SearchIcon, chord: menuChord, listed: "keys" },
  { id: "switchTheme", group: "actions", label: words.switchTheme, icon: SunMoonIcon, chord: { key: "t" }, run: { act: (context) => context.switchTheme() } },
  ...settingDefinitions.theme.options.map(
    ({ value, label }): Command => ({ id: `theme:${value}`, group: "actions", label: words.setTheme(label), icon: themeIcons[value], run: { act: (context) => context.setTheme(value) } }),
  ),
  { id: "undo", group: "actions", label: copy.common.undo, icon: Undo2Icon, chord: ownChords.undo, heard: "own", run: { act: (context) => context.undo() } },
  { id: "redo", group: "actions", label: copy.common.redo, icon: Redo2Icon, chord: ownChords.redo, heard: "own", run: { act: (context) => context.redo() } },
  { id: "editDashboard", group: "actions", label: copy.dashboard.edit.editDashboard, icon: PencilIcon, run: { act: (context) => context.editDashboard() } },
  { id: "moveDown", group: "actions", label: words.moveDown, icon: ArrowDownIcon, chord: menuKeys.ctrlDown, listed: "keys" },
  { id: "moveUp", group: "actions", label: words.moveUp, icon: ArrowUpIcon, chord: menuKeys.ctrlUp, listed: "keys" },
  { id: "searchList", group: "actions", label: words.searchList, icon: SearchIcon, chord: ownChords.searchList, listed: "keys" },
  { id: "sidebar", group: "actions", label: words.sidebar, icon: PanelLeftIcon, chord: ownChords.sidebar, listed: "keys" },
  { id: "saveText", group: "actions", label: words.saveText, icon: CornerDownLeftIcon, chord: ownChords.saveText, listed: "keys" },
  { id: "cancelEdit", group: "actions", label: words.cancelEdit, icon: XIcon, chord: ownChords.cancelEdit, listed: "keys" },
  { id: "clearSelection", group: "actions", label: words.clearSelection, icon: XIcon, chord: ownChords.clearSelection, listed: "keys" },
  { id: "stopEditing", group: "actions", label: words.stopEditing, icon: XIcon, chord: ownChords.stopEditing, listed: "keys" },
];

export function commandsFor<Slug extends string>(nav: Nav, types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): Command[] {
  return [...newCommands(types, parts), ...goToCommands(nav), openNotifications, ...actionCommands];
}

export const appCommands = (nav: Nav): Command[] => commandsFor(nav, entityTypes, webEntityParts);
