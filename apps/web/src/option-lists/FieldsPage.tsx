import { entityTypes, paletteList } from "@jobtracker/shared";
import { ListIcon, type LucideIcon, PaletteIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Page, PageSection } from "../components/Page";
import { OptionListEditor } from "./OptionListEditor";
import { type ListsSection, listsSections } from "./sections";

// A tab per kind of config: each is a sub-route of the Fields & lists page.
export interface FieldsTab {
  slug: string;
  label: string;
  icon: LucideIcon;
  Content: () => ReactElement;
}

export const fieldsBasePath = "/fields";

export const fieldsTabs: readonly [FieldsTab, ...FieldsTab[]] = [
  { slug: "lists", label: "Lists", icon: ListIcon, Content: OptionListsTab },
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

// Every Option list, under each entity type that uses it.
function OptionListsTab() {
  return (
    <>
      {listsSections(entityTypes).map((section) => (
        <ListsSectionCards key={section.id} section={section} />
      ))}
    </>
  );
}

function ListsSectionCards({ section }: { section: ListsSection }) {
  return (
    <PageSection id={section.id} title={section.title}>
      {section.lists.map((definition) => (
        <OptionListEditor key={definition.slug} definition={definition} />
      ))}
    </PageSection>
  );
}

// The Palette every option color comes from.
function ColorsTab() {
  return (
    <PageSection id="colors" title="Colors">
      <OptionListEditor definition={paletteList} />
    </PageSection>
  );
}
