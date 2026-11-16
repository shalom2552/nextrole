import { settingDefinitions } from "@jobtracker/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageSection } from "../components/Page";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsRows } from "./SettingsRows";
import { Loaded } from "../components/LoadError";

export const settingsBasePath = "/settings";

export function settingsSectionPath(section: SettingsSectionLayout): string {
  return `${settingsBasePath}/${section.id}`;
}

const settingsNav = {
  label: "Settings sections",
  items: settingsLayout.map((section) => ({ label: section.title, icon: section.icon, to: settingsSectionPath(section) })),
};

export function SettingsPage({ section }: { section: SettingsSectionLayout }) {
  const settings = useSettings();
  const update = useUpdateSettings();

  return (
    <Page title="Settings" layout="config" nav={settingsNav}>
      <PageSection id={section.id} title={section.title}>
        <Loaded query={settings} title="Couldn't load settings" loading={<Skeleton className="h-loading-card" />}>
          {(values) => <SettingsRows definitions={settingDefinitions} keys={section.keys} values={values} onSave={(patch) => update.mutateAsync(patch)} />}
        </Loaded>
      </PageSection>
    </Page>
  );
}
