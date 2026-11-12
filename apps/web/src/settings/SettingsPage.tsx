import { type Settings, settingDefinitions } from "@jobtracker/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageSection } from "../components/Page";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsCard } from "./SettingsCard";

export function SettingsPage() {
  const settings = useSettings();

  return (
    <Page
      title="Settings"
      layout="config"
      nav={{ label: "Settings sections", items: settingsLayout.map((section) => ({ label: section.title, icon: section.icon, section: section.id })) }}
    >
      {settings.isPending && <Skeleton className="h-loading-card" />}
      {settings.isError && <p className="text-destructive">{settings.error.message}</p>}
      {settings.data &&
        settingsLayout.map((section) => (
          <SettingsSection key={section.id} section={section} settings={settings.data} />
        ))}
    </Page>
  );
}

interface SettingsSectionProps {
  section: SettingsSectionLayout;
  settings: Settings;
}

function SettingsSection({ section, settings }: SettingsSectionProps) {
  const update = useUpdateSettings();

  return (
    <PageSection id={section.id} title={section.title}>
      {section.cards.map((card) => (
        <SettingsCard
          key={card.id}
          title={card.title}
          definitions={settingDefinitions}
          keys={card.keys}
          values={settings}
          onSave={(patch) => update.mutateAsync(patch)}
        />
      ))}
    </PageSection>
  );
}
