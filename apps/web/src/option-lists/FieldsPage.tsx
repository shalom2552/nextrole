import { type EntityType, entityTypes, paletteList } from "@nextrole/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { KanbanSquare, ListIcon, LockIcon, type LucideIcon, PaletteIcon, SlidersHorizontalIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FieldRows, type OpenedField } from "../custom-fields/FieldRows";
import { BuiltInFieldSheet, CustomFieldSheet } from "../custom-fields/FieldSheet";
import { Page, PageSection } from "../components/Page";
import { useHeldWhileDocked } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SegmentedNav } from "../components/SegmentedNav";
import { FixedListsSection } from "../fixed-lists/FixedListsSection";
import { OptionListEditor } from "./OptionListEditor";
import { ListsIndex } from "./ListsIndex";
import { builtInSlug, colorsSlug, fieldPath, fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug, stagesSlug } from "./paths";
import { StagesSection } from "./StagesSection";

export interface FieldsSection {
  slug: string;
  label: string;
  icon: LucideIcon;
  content: () => ReactElement;
}

declare module "@tanstack/history" {
  interface HistoryState {
    fieldSheet?: boolean;
  }
}

function TypeSection({ type }: { type: EntityType }) {
  const router = useRouter();
  const navigate = useNavigate();
  const { field: opened } = useParams({ strict: false }) as { field?: string };
  const openedHere = useLocation({ select: (location) => location.state.fieldSheet === true });
  const builtIn = type.fields.find((field) => field.key === opened) ?? null;
  const customId = opened !== undefined && !builtIn ? opened : null;
  const marked = useHeldWhileDocked(opened);

  // Opening pushes a history entry so phone Back closes the sheet; switching to another field replaces it, and closing steps back over it.
  const open = (field: OpenedField) =>
    navigate({
      to: fieldPath(type.slug, "id" in field ? field.id : field.key),
      state: { fieldSheet: opened === undefined || openedHere },
      replace: opened !== undefined,
      resetScroll: false,
    });
  const close = () => (openedHere ? router.history.back() : navigate({ to: fieldsPagePath(type.slug), replace: true, resetScroll: false }));
  return (
    <PageSection id="fields" title="Fields">
      <RowGroup control={<SegmentedNav label="Record types" items={typeLinks} replace />}>
        <FieldRows type={type} selected={marked} onOpen={(field) => void open(field)} />
      </RowGroup>
      <CustomFieldSheet type={type} fieldId={customId} onClose={() => void close()} />
      <BuiltInFieldSheet field={builtIn} onClose={() => void close()} />
    </PageSection>
  );
}

const typeLinks = entityTypes.map((type) => ({ label: type.labels.title.many, to: fieldsPagePath(type.slug) }));

export const fieldsSections: readonly FieldsSection[] = [
  { slug: stagesSlug, label: "Stages", icon: KanbanSquare, content: () => <StagesSection /> },
  { slug: listsSlug, label: "Lists", icon: ListIcon, content: () => <ListsIndex /> },
  { slug: colorsSlug, label: "Colors", icon: PaletteIcon, content: () => <ColorsSection /> },
  { slug: builtInSlug, label: "Built-in", icon: LockIcon, content: () => <FixedListsSection /> },
];

// Fields is one section whose record types are sub-routes, so it stays current on each of them.
const fieldsNav = {
  label: "Fields & lists sections",
  items: [
    { label: "Fields", icon: SlidersHorizontalIcon, to: typeLinks[0]?.to ?? fieldsBasePath, under: typeLinks.map((link) => link.to) },
    ...fieldsSections.map((section) => ({ label: section.label, icon: section.icon, to: fieldsSectionPath(section.slug) })),
  ],
};

export function TypeFieldsPage({ type }: { type: EntityType }) {
  return (
    <Page title="Fields & lists" layout="config" nav={fieldsNav}>
      <TypeSection type={type} />
    </Page>
  );
}

export function FieldsPage({ section }: { section: FieldsSection }) {
  return (
    <Page title="Fields & lists" layout="config" nav={fieldsNav}>
      {section.content()}
    </Page>
  );
}

function ColorsSection() {
  return (
    <PageSection id="colors" title="Colors" description="Colors a Stage can take.">
      <OptionListEditor definition={paletteList} addLabel="Add color" />
    </PageSection>
  );
}
