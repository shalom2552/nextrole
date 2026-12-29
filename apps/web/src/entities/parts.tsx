import { type EntityParts, type EntityType, entityTypes, libraryTypes, recordTypes, type RecordRef } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { interactionLinkKey } from "../interactions/link-key";
import { useNoteDueDone } from "../notes/use-mark-done";
import type { EntityNav, LoadPage, NavItem, PageRoute } from "../shell/nav";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { rowTick } from "../tasks/TaskTick";
import { useTaskDueDone } from "../tasks/use-tick";
import type { RowLead } from "./EntityListPage";
import { entityLooks } from "./look";
import { listPath, newPath, recordPath } from "./paths";
import type { Markable } from "./use-mark-done";

export type PrefillFrom = (at: RecordRef) => Record<string, string> | undefined;

export interface WebEntityPart {
  icon: LucideIcon;
  shortcut?: string;
  newShortcut?: string;
  newFrom?: PrefillFrom;
  ownPages?: OwnPages;
  rowLead?: RowLead;
  addRow?: () => ReactElement;
  useDueDone?: () => DueDone;
}

export interface DueDone {
  run: (due: Markable) => Promise<unknown>;
  error: string;
}

export type EntityPageKind = "list" | "new" | "record";

interface OwnPages {
  list: LoadPage;
  record: LoadPage;
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: { icon: entityLooks.organizations.icon, shortcut: "o" },
  contacts: { icon: entityLooks.contacts.icon, shortcut: "c" },
  applications: { icon: entityLooks.applications.icon, shortcut: "a" },
  interactions: {
    icon: entityLooks.interactions.icon,
    shortcut: "i",
    newShortcut: "l",
    newFrom: (at) => {
      const key = interactionLinkKey(at.type);
      return key === undefined ? undefined : { [key]: at.id };
    },
  },
  notes: { icon: entityLooks.notes.icon, shortcut: "n", useDueDone: useNoteDueDone },
  blocks: {
    icon: entityLooks.blocks.icon,
    ownPages: {
      list: () =>
        import("../calendar/BlockRedirect").then(({ BlocksRedirect }) => () => <BlocksRedirect />),
      record: () =>
        import("../calendar/BlockRedirect").then(({ BlockRedirect }) => () => <BlockRedirect />),
    },
  },
  tasks: { icon: entityLooks.tasks.icon, rowLead: rowTick, addRow: () => <AddTaskRow />, useDueDone: useTaskDueDone },
};

export function entityNavItems<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): NavItem[] {
  return types.filter((type) => type.capabilities.inNav).map((type) => ({ path: listPath(type), label: type.labels.title.many, icon: parts[type.slug].icon, shortcut: parts[type.slug].shortcut }));
}

export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => {
    const own = parts[type.slug].ownPages;
    if (own) {
      return [
        { path: listPath(type), load: own.list },
        { path: newPath(type), load: own.list },
        { path: recordPath(type, "$id"), load: own.record },
      ];
    }
    const load = (kind: EntityPageKind) => () => import("./page-parts").then(({ entityPage }) => entityPage(type, kind, parts[type.slug]));
    return [
      { path: listPath(type), load: load("list") },
      { path: newPath(type), load: load("new") },
      { path: recordPath(type, "$id"), load: load("record") },
    ];
  });
}

export const entityNav: EntityNav = {
  records: entityNavItems(recordTypes, webEntityParts),
  library: entityNavItems(libraryTypes, webEntityParts),
};
const dueDoneParts = entityTypes.flatMap((type) => {
  const use = webEntityParts[type.slug as keyof typeof webEntityParts]?.useDueDone;
  return use ? [{ slug: type.slug, use }] : [];
});

export function useDueDones(): ReadonlyMap<string, DueDone> {
  const done = dueDoneParts.map(({ slug, use }) => [slug, use()] as const);
  return new Map(done);
}

export const entityPages = entityPageRoutes(entityTypes, webEntityParts);
