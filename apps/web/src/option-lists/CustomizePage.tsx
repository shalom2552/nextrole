import { entityTypes, paletteList } from "@jobtracker/shared";
import { ListIcon, type LucideIcon, PaletteIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Page, PageSection } from "../components/Page";
import { OptionListEditor } from "./OptionListEditor";
import { type ListsSection, listsSections } from "./sections";

// A tab per kind of config: each is a sub-route of the Customize page.
export interface CustomizeTab {
  slug: string;
  label: string;
  icon: LucideIcon;
  Content: () => ReactElement;
}

export const customizeBasePath = "/customize";

export const customizeTabs: readonly [CustomizeTab, ...CustomizeTab[]] = [
  { slug: "lists", label: "Lists", icon: ListIcon, Content: OptionListsTab },
  { slug: "colors", label: "Colors", icon: PaletteIcon, Content: ColorsTab },
];

export function customizeTabPath(tab: CustomizeTab): string {
  return `${customizeBasePath}/${tab.slug}`;
}

const nav = { label: "Customize tabs", items: customizeTabs.map((tab) => ({ label: tab.label, icon: tab.icon, to: customizeTabPath(tab) })) };

export function CustomizePage({ tab }: { tab: CustomizeTab }) {
  return (
    <Page title="Customize" layout="config" nav={nav}>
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
