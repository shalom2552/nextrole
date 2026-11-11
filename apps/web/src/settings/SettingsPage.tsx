import { type Settings, settingDefinitions } from "@jobtracker/shared";
import { useCallback, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useSettings, useUpdateSettings } from "./api";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsCard } from "./SettingsCard";

export function SettingsPage() {
  const settings = useSettings();
  const [dirtyCards, setDirtyCards] = useState<ReadonlySet<string>>(new Set());

  const markDirty = useCallback((cardId: string, dirty: boolean) => {
    setDirtyCards((current) => {
      if (current.has(cardId) === dirty) return current;
      const next = new Set(current);
      if (dirty) next.add(cardId);
      else next.delete(cardId);
      return next;
    });
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="mt-1 text-muted-foreground">How JobTracker works for you.</p>
      </header>
      {settings.isPending && <Skeleton className="h-40" />}
      {settings.isError && <p className="text-destructive">{settings.error.message}</p>}
      {settings.data &&
        settingsLayout.map((section) => (
          <SettingsSection key={section.id} section={section} settings={settings.data} onDirtyChange={markDirty} />
        ))}
      <UnsavedChangesGuard when={dirtyCards.size > 0} />
    </div>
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
    <section aria-labelledby={`settings-${section.id}`} className="flex flex-col gap-4">
      <div>
        <h2 id={`settings-${section.id}`} className="text-lg font-semibold">
          {section.title}
        </h2>
        {section.description && <p className="text-sm text-muted-foreground">{section.description}</p>}
      </div>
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
    </section>
  );
}
