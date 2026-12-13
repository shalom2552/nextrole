import {
  applicationAppliedField,
  applicationType,
  contactApplicationsLink,
  contactType,
  copy,
  contactOrganizationsLink,
  type EntityParts,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  followUpField,
  organizationType,
  taskType,
} from "@nextrole/shared";
import { ApplicationsSection, ApplicationStage, NewApplicationButton } from "../applications/ApplicationsSection";
import { appliedControl } from "../applications/AppliedField";
import { StageHistorySection } from "../applications/StageHistorySection";
import { stageHistoryQuery } from "../applications/stage-history-api";
import type { Action } from "../components/Actions";
import { timelineQuery } from "../interactions/api";
import { FollowUpRow } from "../interactions/FollowUpRow";
import { InteractionsSection } from "../interactions/InteractionsSection";
import { linksQuery } from "../links/api";
import { LinksSection } from "../links/LinksSection";
import { EditedLine } from "../notes/EditedLine";
import { RecordMarkDone } from "../notes/MarkDoneButton";
import { NotesPage } from "../notes/NotesPage";
import { useNoteMenu } from "../notes/use-mark-done";
import type { PageComponent } from "../shell/nav";
import { TasksSection } from "../tasks/TasksSection";
import { RecordTick } from "../tasks/TaskTick";
import { dependentsQuery } from "./api";
import { EntityDetailPage, type Related, type SectionRead } from "./EntityDetailPage";
import { EntityListPage } from "./EntityListPage";
import { EntityNewPage, type NewRow } from "./EntityNewPage";
import type { ComputedControls } from "./EntityRecordView";
import type { EntityPageKind, WebEntityPart } from "./parts";

interface EntityPagePart {
  newRow?: NewRow;
  list?: PageComponent;
  action?: Related;
  caption?: Related;
  cards?: Related;
  related?: Related;
  controls?: (record: EntityRecord) => ComputedControls;
  useMenu?: (record: EntityRecord) => readonly Action[];
  reads?: (id: string) => readonly SectionRead[];
}

export const entityPageParts: Partial<EntityParts<EntityPagePart>> = {
  organizations: {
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
    newRow: { key: followUpField.key, Row: FollowUpRow },
  },
  notes: {
    list: () => <NotesPage />,
    action: (record) => <RecordMarkDone record={record} />,
    caption: (record) => <EditedLine record={record} />,
    useMenu: useNoteMenu,
  },
  tasks: { action: (record) => <RecordTick record={record} /> },
};

export function entityPage(type: EntityType, kind: EntityPageKind, part: WebEntityPart): PageComponent {
  const own = entityPageParts[type.slug as EntitySlug] ?? {};
  switch (kind) {
    case "list":
      return () => own.list?.() ?? <EntityListPage type={type} rowLead={part.rowLead} addRow={part.addRow?.()} />;
    case "new":
      return () => <EntityNewPage type={type} icon={part.icon} caption={own.caption !== undefined} newRow={own.newRow} />;
    case "record":
      return () => <EntityDetailPage type={type} icon={part.icon} {...own} />;
  }
}
