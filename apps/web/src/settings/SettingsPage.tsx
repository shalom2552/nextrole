import { settingDefinitions } from "@jobtracker/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageSection } from "../components/Page";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsRows } from "./SettingsRows";
import { LoadError } from "../components/LoadError";

export const settingsBasePath = "/settings";

export function settingsSectionPath(section: SettingsSectionLayout): string {
  return `${settingsBasePath}/${section.id}`;
}

export const settingsNav = {
  label: "Settings sections",
  items: settingsLayout.map((section) => ({ label: section.title, icon: section.icon, to: settingsSectionPath(section) })),
};

export function SettingsPage({ section }: { section: SettingsSectionLayout }) {
  const settings = useSettings();
  const update = useUpdateSettings();

  return (
    <Page title="Settings" layout="config" nav={settingsNav} section={{ title: section.title, index: settingsBasePath }}>
      <PageSection id={section.id} title={section.title}>
        {settings.isPending && <Skeleton className="h-loading-card" />}
        {settings.isError && <LoadError title="Couldn't load settings" error={settings.error.message} onRetry={() => void settings.refetch()} />}
        {settings.data && (
          <SettingsRows
            definitions={settingDefinitions}
            keys={section.keys}
            values={settings.data}
            onSave={(patch) => update.mutateAsync(patch)}
          />
        )}
      </PageSection>
    </Page>
  );
}
