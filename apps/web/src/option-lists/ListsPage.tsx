import { entityTypes, paletteList } from "@jobtracker/shared";
import { type ReactElement, useCallback } from "react";
import { Page, PageSection } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { type MarkDirty, useDirtySet } from "../hooks/use-dirty-set";
import { OptionListEditor } from "./OptionListEditor";
import { type ListsSection, listsSections } from "./sections";

// A tab per kind of config (decisions D40): each is a sub-route of the Lists page.
export interface ListsTab {
  slug: string;
  label: string;
  Content: (props: { onDirtyChange: MarkDirty }) => ReactElement;
}

export const listsBasePath = "/lists";

export const listsTabs: readonly [ListsTab, ...ListsTab[]] = [
  { slug: "lists", label: "Lists", Content: OptionListsTab },
  { slug: "colors", label: "Colors", Content: ColorsTab },
];

export function listsTabPath(tab: ListsTab): string {
  return `${listsBasePath}/${tab.slug}`;
}

const nav = { label: "Lists tabs", items: listsTabs.map((tab) => ({ label: tab.label, to: listsTabPath(tab) })) };

export function ListsPage({ tab }: { tab: ListsTab }) {
  const dirty = useDirtySet();

  return (
    <Page title="Lists" layout="config" nav={nav}>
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
  return <OptionListEditor definition={paletteList} onDirtyChange={onDirtyChange} />;
}
