import { entityTypes, paletteList } from "@jobtracker/shared";
import { ListIcon, type LucideIcon, PaletteIcon, TextCursorInputIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Page, PageSection } from "../components/Page";
import { BuiltInFields } from "./BuiltInFields";
import { OptionListEditor } from "./OptionListEditor";
import { type FieldsSection, fieldsSections, sharedLists } from "./sections";

export interface FieldsTab {
  slug: string;
  label: string;
  icon: LucideIcon;
  Content: () => ReactElement;
}

export const fieldsBasePath = "/fields";

export const fieldsTabs: readonly [FieldsTab, ...FieldsTab[]] = [
  { slug: "fields", label: "Fields", icon: TextCursorInputIcon, Content: EntitiesTab },
  { slug: "lists", label: "Lists", icon: ListIcon, Content: ListsTab },
  { slug: "colors", label: "Colors", icon: PaletteIcon, Content: ColorsTab },
];

export function fieldsTabPath(tab: FieldsTab): string {
  return `${fieldsBasePath}/${tab.slug}`;
}

const nav = { label: "Fields & lists tabs", items: fieldsTabs.map((tab) => ({ label: tab.label, icon: tab.icon, to: fieldsTabPath(tab) })) };

export function FieldsPage({ tab }: { tab: FieldsTab }) {
  return (
    <Page title="Fields & lists" layout="config" nav={nav}>
      <tab.Content />
    </Page>
  );
}

function EntitiesTab() {
  return (
    <>
      {fieldsSections(entityTypes).map((section) => (
        <EntityFields key={section.id} section={section} />
      ))}
    </>
  );
}

function EntityFields({ section }: { section: FieldsSection }) {
  return (
    <PageSection id={section.id} title={section.title}>
      <BuiltInFields fields={section.fields} />
      {section.lists.map((definition) => (
        <OptionListEditor key={definition.slug} definition={definition} />
      ))}
    </PageSection>
  );
}

function ListsTab() {
  return (
    <PageSection id="shared" title="Shared lists">
      {sharedLists().map((definition) => (
        <OptionListEditor key={definition.slug} definition={definition} />
      ))}
    </PageSection>
  );
}

function ColorsTab() {
  return (
    <PageSection id="colors" title="Colors">
      <OptionListEditor definition={paletteList} />
    </PageSection>
  );
}
