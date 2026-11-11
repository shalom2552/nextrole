import { Page, PageSection } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useDirtySet } from "../hooks/use-dirty-set";
import { listsLayout } from "./layout";
import { OptionListEditor } from "./OptionListEditor";

export function ListsPage() {
  const dirty = useDirtySet();

  return (
    <Page title="Lists" description="The choices you pick from across JobTracker, and their colours.">
      {listsLayout.map((section) => (
        <PageSection key={section.id} id={section.id} title={section.title}>
          {section.lists.map((definition) => (
            <OptionListEditor key={definition.slug} definition={definition} onDirtyChange={dirty.mark} />
          ))}
        </PageSection>
      ))}
      <UnsavedChangesGuard when={dirty.any} />
    </Page>
  );
}
