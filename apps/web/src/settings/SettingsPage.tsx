import { copy, settingDefinitions } from "@nextrole/shared";
import { Page, PageSection } from "../components/Page";
import { RowGroup } from "../components/RowGroup";
import { useSettings, useUpdateSettings } from "./api";
import type { ComponentType, ReactNode } from "react";
import { ExternalCalendarsGroup } from "../calendar/ExternalCalendarsGroup";
import { HelpSection } from "../commands/HelpSection";
import { DataSection } from "../data/DataSection";
import { DevicePushGroup } from "../notifications/DevicePushGroup";
import { ProfileSection } from "../profile/ProfileSection";
import { type BodySectionId, type SettingsGroupLayout, type SettingsSectionLayout, settingIcons } from "./layout";
import { settingsNav } from "./sections-nav";
import { SettingsRows } from "./SettingsRows";
import { Loaded, LoadingBlock } from "../components/LoadError";

const settingsBodies: Record<BodySectionId, ComponentType> = { profile: ProfileSection, data: DataSection, help: HelpSection };

const bodyOf = (section: SettingsSectionLayout): ComponentType | undefined => (settingsBodies as Partial<Record<string, ComponentType>>)[section.id];

const nav = settingsNav((section) => () => <SettingsSection section={section} />);

export function SettingsPage({ section }: { section: SettingsSectionLayout }) {
  return (
    <Page title={copy.app.settings.title} layout="config" nav={nav}>
      <SettingsSection section={section} />
    </Page>
  );
}

function SettingsSection({ section }: { section: SettingsSectionLayout }) {
  const Body = bodyOf(section);
  return (
    <PageSection id={section.id} title={section.title}>
      {Body ? (
        <Body />
      ) : (
        section.groups && (
          <SettingGroups groups={section.groups} before={section.id === "notifications" ? <DevicePushGroup /> : undefined} after={section.id === "calendar" ? <ExternalCalendarsGroup /> : undefined} />
        )
      )}
    </PageSection>
  );
}

function SettingGroups({ groups, before, after }: { groups: readonly SettingsGroupLayout[]; before?: ReactNode; after?: ReactNode }) {
  const settings = useSettings();
  const update = useUpdateSettings();
  return (
    <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" />}>
      {(values) => (
        <>
          {before}
          {groups.map((group, index) => (
            <RowGroup key={group.title ?? index} title={group.title}>
              <SettingsRows definitions={settingDefinitions} keys={group.keys} values={values} beside={group.beside} icons={settingIcons} onSave={(patch) => update.mutateAsync(patch)} />
            </RowGroup>
          ))}
          {after}
        </>
      )}
    </Loaded>
  );
}
