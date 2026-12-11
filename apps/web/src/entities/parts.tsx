import {
  applicationAppliedField,
  applicationType,
  contactApplicationsLink,
  contactType,
  copy,
  contactOrganizationsLink,
  type EntityParts,
  type EntityRecord,
  type EntityType,
  entityTypes,
  libraryTypes,
  organizationType,
  recordTypes,
  type RecordRef,
  followUpField,
  taskType,
} from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ApplicationsSection, ApplicationStage, NewApplicationButton } from "../applications/ApplicationsSection";
import { appliedControl } from "../applications/AppliedField";
import { StageHistorySection } from "../applications/StageHistorySection";
import { BlockRedirect, BlocksRedirect } from "../calendar/BlockRedirect";
import { stageHistoryQuery } from "../applications/stage-history-api";
import { timelineQuery } from "../interactions/api";
import { FollowUpRow } from "../interactions/FollowUpRow";
import { InteractionsSection, interactionLinkKey } from "../interactions/InteractionsSection";
import { linksQuery } from "../links/api";
import { LinksSection } from "../links/LinksSection";
import { EditedLine } from "../notes/EditedLine";
import { RecordMarkDone } from "../notes/MarkDoneButton";
import { NotesPage } from "../notes/NotesPage";
import { type MarkableNote, useNoteDueDone, useNoteMenu } from "../notes/use-mark-done";
import type { EntityNav, NavItem, PageRoute } from "../shell/nav";
import { RecordTick, rowTick } from "../tasks/TaskTick";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { TasksSection } from "../tasks/TasksSection";
import { useTaskDueDone } from "../tasks/use-tick";
import { dependentsQuery } from "./api";
import { EntityDetailPage, type Related, type SectionRead } from "./EntityDetailPage";
import type { ComputedControls } from "./EntityRecordView";
import type { Action } from "../components/Actions";
import { EntityListPage, type RowLead } from "./EntityListPage";
import { EntityNewPage, type NewRow } from "./EntityNewPage";
import { entityLooks } from "./look";
import { listPath, newPath, recordPath } from "./paths";

export type PrefillFrom = (at: RecordRef) => Record<string, string> | undefined;

export interface OwnPages {
  list: () => ReactElement;
  record: () => ReactElement;
}

export interface WebEntityPart {
  icon: LucideIcon;
  shortcut?: string;
  ownPages?: OwnPages;
  newShortcut?: string;
  newFrom?: PrefillFrom;
  newRow?: NewRow;
  list?: () => ReactElement;
  rowLead?: RowLead;
  addRow?: (boxed: boolean) => ReactElement;
  action?: Related;
  caption?: Related;
  cards?: Related;
  related?: Related;
  controls?: (record: EntityRecord) => ComputedControls;
  useMenu?: (record: EntityRecord) => readonly Action[];
  reads?: (id: string) => readonly SectionRead[];
  useDueDone?: () => DueDone;
}

export interface DueDone {
  run: (due: MarkableNote) => Promise<unknown>;
  error: string;
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: {
    icon: entityLooks.organizations.icon,
    shortcut: "o",
    action: (record) => <NewApplicationButton id={record.id} />,
    cards: (record) => (
      <>
        <ApplicationsSection id={record.id} />
        <InteractionsSection of={organizationType} record={record} />
      </>
    ),
    related: (record) => <LinksSection link={contactOrganizationsLink} of={{ organization: record.id }} noun={copy.terms.person} />,
    reads: (id) => [dependentsQuery(organizationType, id, applicationType), timelineQuery(organizationType, id), linksQuery(contactOrganizationsLink, { organization: id })],
  },
  contacts: {
    icon: entityLooks.contacts.icon,
    shortcut: "c",
    cards: (record) => (
      <>
        <InteractionsSection of={contactType} record={record} />
        <TasksSection of={contactType} id={record.id} />
      </>
    ),
    related: (record) => (
      <>
        <LinksSection link={contactOrganizationsLink} of={{ contact: record.id }} />
        <LinksSection link={contactApplicationsLink} of={{ contact: record.id }} detail="record" trailing={(row) => <ApplicationStage values={row.other.values} />} />
      </>
    ),
    reads: (id) => [
      timelineQuery(contactType, id),
      dependentsQuery(contactType, id, taskType),
      linksQuery(contactOrganizationsLink, { contact: id }),
      linksQuery(contactApplicationsLink, { contact: id }),
    ],
  },
  applications: {
    icon: entityLooks.applications.icon,
    shortcut: "a",
    cards: (record) => (
      <>
        <InteractionsSection of={applicationType} record={record} />
        <TasksSection of={applicationType} id={record.id} />
        <StageHistorySection applicationId={record.id} />
      </>
    ),
    related: (record) => <LinksSection link={contactApplicationsLink} of={{ application: record.id }} noun={copy.terms.person} />,
    controls: (record) => ({ [applicationAppliedField.key]: appliedControl(record) }),
    reads: (id) => [timelineQuery(applicationType, id), dependentsQuery(applicationType, id, taskType), stageHistoryQuery(id), linksQuery(contactApplicationsLink, { application: id })],
  },
  interactions: {
    icon: entityLooks.interactions.icon,
    shortcut: "i",
    newShortcut: "l",
    newRow: { key: followUpField.key, Row: FollowUpRow },
    newFrom: (at) => {
      const key = interactionLinkKey(at.type);
      return key === undefined ? undefined : { [key]: at.id };
    },
  },
  notes: {
    icon: entityLooks.notes.icon,
    shortcut: "n",
    list: () => <NotesPage />,
    action: (record) => <RecordMarkDone record={record} />,
    caption: (record) => <EditedLine record={record} />,
    useMenu: useNoteMenu,
    useDueDone: useNoteDueDone,
  },
  blocks: {
    icon: entityLooks.blocks.icon,
    ownPages: { list: () => <BlocksRedirect />, record: () => <BlockRedirect /> },
  },
  tasks: { icon: entityLooks.tasks.icon, rowLead: rowTick, addRow: (boxed) => <AddTaskRow boxed={boxed} />, action: (record) => <RecordTick record={record} />, useDueDone: useTaskDueDone },
};

export function entityNavItems<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): NavItem[] {
  return types.filter((type) => type.capabilities.inNav).map((type) => ({ path: listPath(type), label: type.labels.title.many, icon: parts[type.slug].icon, shortcut: parts[type.slug].shortcut }));
}

export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => {
    const own = parts[type.slug].ownPages;
    if (own) {
      return [
        { path: listPath(type), page: own.list },
        { path: newPath(type), page: own.list },
        { path: recordPath(type, "$id"), page: own.record },
      ];
    }
    return [
      { path: listPath(type), page: () => parts[type.slug].list?.() ?? <EntityListPage type={type} rowLead={parts[type.slug].rowLead} addRow={parts[type.slug].addRow?.(true)} /> },
      { path: newPath(type), page: () => <EntityNewPage type={type} icon={parts[type.slug].icon} caption={parts[type.slug].caption !== undefined} newRow={parts[type.slug].newRow} /> },
      { path: recordPath(type, "$id"), page: () => <EntityDetailPage type={type} {...parts[type.slug]} /> },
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
