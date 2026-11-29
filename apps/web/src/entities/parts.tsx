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
  organizationType,
} from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ApplicationsSection, ApplicationStage, NewApplicationButton } from "../applications/ApplicationsSection";
import { appliedControl } from "../applications/AppliedField";
import { StageHistorySection } from "../applications/StageHistorySection";
import { InteractionsSection } from "../interactions/InteractionsSection";
import { LinksSection } from "../links/LinksSection";
import { EditedLine } from "../notes/EditedLine";
import { DateWords } from "../notes/WhenText";
import { MarkDoneButton } from "../notes/MarkDoneButton";
import { NotesPage } from "../notes/NotesPage";
import { markableNote, useNoteMenu } from "../notes/use-mark-done";
import type { NavItem, PageRoute } from "../shell/nav";
import { EntityDetailPage, type Related } from "./EntityDetailPage";
import type { ComputedControls } from "./EntityRecordView";
import type { Action } from "../components/Actions";
import { EntityListPage } from "./EntityListPage";
import { EntityNewPage } from "./EntityNewPage";
import { entityLooks } from "./look";
import { listPath, newPath, recordPath } from "./paths";

interface WebEntityPart {
  icon: LucideIcon;
  list?: () => ReactElement;
  action?: Related;
  factsAfter?: Related;
  cards?: Related;
  related?: Related;
  controls?: (record: EntityRecord) => ComputedControls;
  useMenu?: (record: EntityRecord) => readonly Action[];
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: {
    icon: entityLooks.organizations.icon,
    action: (record) => <NewApplicationButton id={record.id} />,
    cards: (record) => (
      <>
        <ApplicationsSection id={record.id} />
        <InteractionsSection of={organizationType} record={record} />
      </>
    ),
    related: (record) => <LinksSection link={contactOrganizationsLink} of={{ organization: record.id }} noun={copy.terms.person} />,
  },
  contacts: {
    icon: entityLooks.contacts.icon,
    cards: (record) => <InteractionsSection of={contactType} record={record} />,
    related: (record) => (
      <>
        <LinksSection link={contactOrganizationsLink} of={{ contact: record.id }} />
        <LinksSection link={contactApplicationsLink} of={{ contact: record.id }} detail="record" trailing={(row) => <ApplicationStage values={row.other.values} />} />
      </>
    ),
  },
  applications: {
    icon: entityLooks.applications.icon,
    cards: (record) => (
      <>
        <InteractionsSection of={applicationType} record={record} />
        <StageHistorySection applicationId={record.id} />
      </>
    ),
    related: (record) => <LinksSection link={contactApplicationsLink} of={{ application: record.id }} noun={copy.terms.person} />,
    controls: (record) => ({ [applicationAppliedField.key]: appliedControl(record) }),
  },
  interactions: { icon: entityLooks.interactions.icon },
  notes: {
    icon: entityLooks.notes.icon,
    list: () => <NotesPage />,
    action: (record) => {
      const note = markableNote(record);
      return note && <MarkDoneButton note={note} place="header" />;
    },
    factsAfter: (record) => <DateWords values={record.values} />,
    cards: (record) => <EditedLine record={record} />,
    useMenu: useNoteMenu,
  },
};

export function entityNavItems<Slug extends string>(
  types: readonly EntityType<Slug>[],
  parts: EntityParts<WebEntityPart, Slug>,
): NavItem[] {
  return types
    .filter((type) => type.capabilities.inNav)
    .map((type) => ({ path: listPath(type), label: type.labels.title.many, icon: parts[type.slug].icon }));
}

export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => [
    { path: listPath(type), page: () => parts[type.slug].list?.() ?? <EntityListPage type={type} /> },
    { path: newPath(type), page: () => <EntityNewPage type={type} icon={parts[type.slug].icon} /> },
    { path: recordPath(type, "$id"), page: () => <EntityDetailPage type={type} {...parts[type.slug]} /> },
  ]);
}

export const entityNav = entityNavItems(entityTypes, webEntityParts);
export const entityPages = entityPageRoutes(entityTypes, webEntityParts);
