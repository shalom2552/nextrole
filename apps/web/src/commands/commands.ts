import { copy, type EntityParts, type EntityType, entityTypes, namedByText, noteType, type RecordRef } from "@nextrole/shared";
import { BellIcon, type LucideIcon, PanelLeftIcon, PencilIcon, Redo2Icon, SearchIcon, SunMoonIcon, Undo2Icon } from "lucide-react";
import { isCurrentItem } from "../components/PageNav";
import { type WebEntityPart, webEntityParts } from "../entities/parts";
import { newLabel, newPath } from "../entities/paths";
import { reminderIcon } from "../notifications/look";
import { landingPath, type Nav, navItems } from "../shell/nav";
import { type Chord, menuChord, ownChords, singleKey } from "./keys";

export type CommandGroup = "new" | "goTo" | "actions";

export const commandGroups: readonly CommandGroup[] = ["new", "goTo", "actions"];

export interface CommandContext {
  switchTheme: () => void;
  undo: () => void;
  redo: () => void;
  editDashboard: () => void;
  openNotifications: () => void;
}

export type CommandRun =
  | { to: string; from?: (at: RecordRef) => Record<string, string> | undefined; search?: (today: string) => Record<string, string> }
  | { act: (context: CommandContext) => void };

interface CommandBase {
  id: string;
  group: CommandGroup;
  label: string;
  detail?: string;
  icon: LucideIcon;
  chord?: Chord;
  named?: { field: string; thing: string };
}

export type Command = CommandBase & ({ run: CommandRun; heard?: "own"; listed?: never } | { listed: "keys"; chord: Chord; run?: never; heard?: never });

const words = copy.app.commands;

function goToCommands(nav: Nav): Command[] {
  return navItems(nav).flatMap((item) => {
    const landing = landingPath(item);
    const sections = (item.sections ?? []).filter((section) => !isCurrentItem(landing, section));
    return [
      { id: `goTo:${item.path}`, group: "goTo", label: copy.common.goTo(item.label), icon: item.icon, chord: singleKey(item.key), run: { to: landing } },
      ...sections.map((section): Command => ({
        id: `goTo:${section.to}`,
        group: "goTo",
        label: copy.common.goTo(section.label),
        detail: item.label,
        icon: section.icon ?? item.icon,
        chord: singleKey(section.key),
        run: { to: section.to },
      })),
    ];
  });
}

function newCommands<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): Command[] {
  return [
    ...types.map((type): Command => {
      const part = parts[type.slug];
      const named = namedByText(type) ? { named: { field: type.titleField, thing: type.labels.title.one } } : {};
      return { id: `new:${type.slug}`, group: "new", label: newLabel(type), icon: part.icon, chord: singleKey(part.newKey), run: { to: newPath(type), from: part.newFrom }, ...named };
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
  { id: "undo", group: "actions", label: copy.common.undo, icon: Undo2Icon, chord: ownChords.undo, heard: "own", run: { act: (context) => context.undo() } },
  { id: "redo", group: "actions", label: copy.common.redo, icon: Redo2Icon, chord: ownChords.redo, heard: "own", run: { act: (context) => context.redo() } },
  { id: "editDashboard", group: "actions", label: copy.dashboard.edit.editDashboard, icon: PencilIcon, run: { act: (context) => context.editDashboard() } },
  { id: "openNotifications", group: "actions", label: words.openNotifications, icon: BellIcon, run: { act: (context) => context.openNotifications() } },
  { id: "searchList", group: "actions", label: words.searchList, icon: SearchIcon, chord: ownChords.searchList, listed: "keys" },
  { id: "sidebar", group: "actions", label: words.sidebar, icon: PanelLeftIcon, chord: ownChords.sidebar, listed: "keys" },
];

export function commandsFor<Slug extends string>(nav: Nav, types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): Command[] {
  return [...newCommands(types, parts), ...goToCommands(nav), ...actionCommands];
}

export const appCommands = (nav: Nav): Command[] => commandsFor(nav, entityTypes, webEntityParts);
