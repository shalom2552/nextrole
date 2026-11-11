import { type Settings, settingDefinitions } from "@jobtracker/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageSection } from "../components/Page";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useDirtySet } from "../hooks/use-dirty-set";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsCard } from "./SettingsCard";

export function SettingsPage() {
  const settings = useSettings();
  const dirty = useDirtySet();

  return (
    <Page title="Settings" description="How JobTracker works for you.">
      {settings.isPending && <Skeleton className="h-40" />}
      {settings.isError && <p className="text-destructive">{settings.error.message}</p>}
      {settings.data &&
        settingsLayout.map((section) => (
          <SettingsSection key={section.id} section={section} settings={settings.data} onDirtyChange={dirty.mark} />
        ))}
      <UnsavedChangesGuard when={dirty.any} />
    </Page>
  );
}

interface SettingsSectionProps {
  section: SettingsSectionLayout;
  settings: Settings;
  onDirtyChange: (cardId: string, dirty: boolean) => void;
}

function SettingsSection({ section, settings, onDirtyChange }: SettingsSectionProps) {
  const update = useUpdateSettings();

  return (
    <PageSection id={section.id} title={section.title} description={section.description}>
      {section.cards.map((card) => (
        <SettingsCard
          key={card.id}
          id={card.id}
          title={card.title}
          description={card.description}
          definitions={settingDefinitions}
          keys={card.keys}
          values={settings}
          onSave={(patch) => update.mutateAsync(patch)}
          onDirtyChange={onDirtyChange}
        />
      ))}
    </PageSection>
  );
}
