import { copy, settingDefinitions } from "@nextrole/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Page, PageSection } from "../components/Page";
import { RowGroup } from "../components/RowGroup";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsGroupLayout, type SettingsSectionLayout, settingIcons, settingsLayout } from "./layout";
import { SettingsRows } from "./SettingsRows";
import { Loaded } from "../components/LoadError";

export const settingsBasePath = "/settings";

export function settingsSectionPath(section: SettingsSectionLayout): string {
  return `${settingsBasePath}/${section.id}`;
}

const settingsNav = {
  label: copy.app.settings.sectionsLabel,
  items: settingsLayout.map((section) => ({ label: section.title, icon: section.icon, to: settingsSectionPath(section) })),
};

export function SettingsPage({ section }: { section: SettingsSectionLayout }) {
  return (
    <Page title={copy.app.settings.title} layout="config" nav={settingsNav}>
      <PageSection id={section.id} title={section.title} description={section.description}>
        {section.Body ? <section.Body /> : <SettingGroups groups={section.groups} />}
      </PageSection>
    </Page>
  );
}

function SettingGroups({ groups }: { groups: readonly SettingsGroupLayout[] }) {
  const settings = useSettings();
  const update = useUpdateSettings();
  return (
    <Loaded query={settings} title={copy.app.settings.loadError} loading={<Skeleton className="h-loading-card" />}>
      {(values) =>
        groups.map((group, index) => (
          <RowGroup key={group.title ?? index} title={group.title} description={group.description}>
            <SettingsRows definitions={settingDefinitions} keys={group.keys} values={values} icons={settingIcons} onSave={(patch) => update.mutateAsync(patch)} />
          </RowGroup>
        ))
      }
    </Loaded>
  );
}
