import { entityTypes, paletteList } from "@jobtracker/shared";
import { ListIcon, LockIcon, type LucideIcon, PaletteIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Page, PageSection } from "../components/Page";
import { BuiltInFields } from "./BuiltInFields";
import { OptionListEditor } from "./OptionListEditor";
import { listsTabLists } from "./sections";

export interface FieldsTab {
  slug: string;
  label: string;
  icon: LucideIcon;
  Content: () => ReactElement;
}

export const fieldsBasePath = "/fields";

export const fieldsTabs: readonly [FieldsTab, ...FieldsTab[]] = [
  { slug: "lists", label: "Lists", icon: ListIcon, Content: ListsTab },
  { slug: "colors", label: "Colors", icon: PaletteIcon, Content: ColorsTab },
  { slug: "built-in", label: "Built-in", icon: LockIcon, Content: BuiltInTab },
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

function ListsTab() {
  return (
    <PageSection
      id="lists"
      title="Lists"
      description="The choices offered in menus. Renaming a value updates every record that uses it; removing one moves those records to another value."
    >
      {listsTabLists().map((definition) => (
        <OptionListEditor key={definition.slug} definition={definition} />
      ))}
    </PageSection>
  );
}

function ColorsTab() {
  return (
    <PageSection id="colors" title="Colors" description="Every colored list picks from these. Change one here and it changes everywhere it is used.">
      <OptionListEditor definition={paletteList} />
    </PageSection>
  );
}

function BuiltInTab() {
  return (
    <PageSection id="built-in" title="Built-in" description="The fields each record type comes with, so they can't be edited.">
      <BuiltInFields types={entityTypes} />
    </PageSection>
  );
}
