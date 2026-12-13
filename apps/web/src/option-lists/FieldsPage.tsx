import { copy, type EntityType, managedFields, paletteList } from "@nextrole/shared";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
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
import { type FieldsSection, fieldsNav, typeLinks } from "./sections";
import { builtInSlug, colorsSlug, fieldPath, fieldsPagePath, listsSlug, stagesSlug } from "./paths";
import { StagesSection } from "./StagesSection";

const text = copy.optionLists;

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

const sectionContent: Record<FieldsSection["slug"], () => ReactElement> = {
  [listsSlug]: () => <ListsIndex />,
  [stagesSlug]: () => <StagesSection />,
  [colorsSlug]: () => <ColorsSection />,
  [builtInSlug]: () => <FixedListsSection />,
};

const nav = fieldsNav({ type: (type) => () => <TypeSection type={type} />, section: (section) => sectionContent[section.slug] });

export function TypeFieldsPage({ type }: { type: EntityType }) {
  return (
    <Page title={text.page.title} layout="config" nav={nav}>
      <TypeSection type={type} />
    </Page>
  );
}

export function FieldsPage({ section }: { section: FieldsSection }) {
  return (
    <Page title={text.page.title} layout="config" nav={nav}>
      {sectionContent[section.slug]()}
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
