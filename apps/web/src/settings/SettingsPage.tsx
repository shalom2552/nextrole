import { copy, settingDefinitions } from "@nextrole/shared";
import { Page, PageSection, type SectionsNav } from "../components/Page";
import { RowGroup } from "../components/RowGroup";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsGroupLayout, type SettingsSectionLayout, settingIcons } from "./layout";
import { SettingsRows } from "./SettingsRows";
import { Loaded, LoadingBlock } from "../components/LoadError";

export const settingsBasePath = "/settings";

export function settingsSectionPath(section: SettingsSectionLayout): string {
  return `${settingsBasePath}/${section.id}`;
}

export function SettingsPage({ section, nav }: { section: SettingsSectionLayout; nav: SectionsNav }) {
  return (
    <Page title={copy.app.settings.title} layout="config" nav={nav}>
      <SettingsSection section={section} />
    </Page>
  );
}

export function SettingsSection({ section }: { section: SettingsSectionLayout }) {
  return (
    <PageSection id={section.id} title={section.title} description={section.description}>
      {section.Body ? <section.Body /> : <SettingGroups groups={section.groups} />}
    </PageSection>
  );
}

function SettingGroups({ groups }: { groups: readonly SettingsGroupLayout[] }) {
  const settings = useSettings();
  const update = useUpdateSettings();
  return (
    <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" />}>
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
