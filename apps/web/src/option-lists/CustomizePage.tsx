import { entityTypes, paletteList } from "@jobtracker/shared";
import { ListIcon, type LucideIcon, PaletteIcon } from "lucide-react";
import { type ReactElement, useCallback } from "react";
import { Page, PageSection } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { type MarkDirty, useDirtySet } from "../hooks/use-dirty-set";
import { OptionListEditor } from "./OptionListEditor";
import { type ListsSection, listsSections } from "./sections";

// A tab per kind of config (decisions D40): each is a sub-route of the Customize page.
export interface CustomizeTab {
  slug: string;
  label: string;
  icon: LucideIcon;
  Content: (props: { onDirtyChange: MarkDirty }) => ReactElement;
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
  const dirty = useDirtySet();

  return (
    <Page title="Customize" layout="config" nav={nav}>
      <tab.Content onDirtyChange={dirty.mark} />
      <UnsavedChangesGuard when={dirty.any} />
    </Page>
  );
}

// Every Option list, under each entity type that uses it.
function OptionListsTab({ onDirtyChange }: { onDirtyChange: MarkDirty }) {
  return (
    <>
      {listsSections(entityTypes).map((section) => (
        <ListsSectionCards key={section.id} section={section} onDirtyChange={onDirtyChange} />
      ))}
    </>
  );
}

function ListsSectionCards({ section, onDirtyChange }: { section: ListsSection; onDirtyChange: MarkDirty }) {
  // A list can show in several sections; each card's edits are its own.
  const mark = useCallback((slug: string, dirty: boolean) => onDirtyChange(`${section.id}/${slug}`, dirty), [section.id, onDirtyChange]);
  return (
    <PageSection id={section.id} title={section.title}>
      {section.lists.map((definition) => (
        <OptionListEditor key={definition.slug} definition={definition} onDirtyChange={mark} />
      ))}
    </PageSection>
  );
}

// The Palette every option color comes from (decisions D13).
function ColorsTab({ onDirtyChange }: { onDirtyChange: MarkDirty }) {
  return (
    <PageSection id="colors" title="Colors">
      <OptionListEditor definition={paletteList} onDirtyChange={onDirtyChange} />
    </PageSection>
  );
}
