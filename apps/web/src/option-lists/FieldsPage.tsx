import { copy, type EntityType, managedFields, paletteList, shownTypes } from "@nextrole/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { KanbanSquare, ListIcon, LockIcon, type LucideIcon, PaletteIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FieldRows, type OpenedField } from "../custom-fields/FieldRows";
import { BuiltInFieldSheet, CustomFieldSheet } from "../custom-fields/FieldSheet";
import { Page, PageSection, type SectionsNav } from "../components/Page";
import { useHeldWhileDocked } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SegmentedNav } from "../components/SegmentedNav";
import { FixedListsSection } from "../fixed-lists/FixedListsSection";
import { OptionListEditor } from "./OptionListEditor";
import { ListsIndex } from "./ListsIndex";
import { builtInSlug, colorsSlug, fieldPath, fieldsPagePath, listsSlug, stagesSlug } from "./paths";
import { StagesSection } from "./StagesSection";

const text = copy.optionLists;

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

export function TypeSection({ type }: { type: EntityType }) {
  const router = useRouter();
  const navigate = useNavigate();
  const { field: opened } = useParams({ strict: false }) as { field?: string };
  const openedHere = useLocation({ select: (location) => location.state.fieldSheet === true });
  const builtIn = managedFields(type).find((field) => field.key === opened) ?? null;
  const customId = opened !== undefined && !builtIn ? opened : null;
  const marked = useHeldWhileDocked(opened);

  const open = (field: OpenedField) =>
    navigate({
      to: fieldPath(type.slug, "id" in field ? field.id : field.key),
      state: { fieldSheet: opened === undefined || openedHere },
      replace: opened !== undefined,
      resetScroll: false,
    });
  const close = () => (openedHere ? router.history.back() : navigate({ to: fieldsPagePath(type.slug), replace: true, resetScroll: false }));
  return (
    <PageSection id="fields" title={text.fields.title} description={text.fields.description}>
      <RowGroup control={<SegmentedNav label={text.page.recordTypesLabel} items={typeLinks} />}>
        <FieldRows type={type} selected={marked} onOpen={(field) => void open(field)} />
      </RowGroup>
      <CustomFieldSheet type={type} fieldId={customId} onClose={() => void close()} />
      <BuiltInFieldSheet field={builtIn} onClose={() => void close()} />
    </PageSection>
  );
}

export const typeLinks = shownTypes.map((type) => ({ label: type.labels.title.many, to: fieldsPagePath(type.slug) }));

export const fieldsSections: readonly FieldsSection[] = [
  { slug: listsSlug, label: text.sections.lists, icon: ListIcon, content: () => <ListsIndex /> },
  { slug: stagesSlug, label: text.sections.stages, icon: KanbanSquare, content: () => <StagesSection /> },
  { slug: colorsSlug, label: text.sections.colors, icon: PaletteIcon, content: () => <ColorsSection /> },
  { slug: builtInSlug, label: text.sections.builtIn, icon: LockIcon, content: () => <FixedListsSection /> },
];

export function TypeFieldsPage({ type, nav }: { type: EntityType; nav: SectionsNav }) {
  return (
    <Page title={text.page.title} layout="config" nav={nav}>
      <TypeSection type={type} />
    </Page>
  );
}

export function FieldsPage({ section, nav }: { section: FieldsSection; nav: SectionsNav }) {
  return (
    <Page title={text.page.title} layout="config" nav={nav}>
      {section.content()}
    </Page>
  );
}

function ColorsSection() {
  return (
    <PageSection id="colors" title={text.colors.title} description={text.colors.description}>
      <OptionListEditor definition={paletteList} />
    </PageSection>
  );
}
