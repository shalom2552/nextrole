import type { EntityType, EntityValues } from "@jobtracker/shared";
import { useEffect, useState } from "react";
import { CardSaveFooter } from "../components/CardSaveFooter";
import { TitledCard } from "../components/TitledCard";
import { EntityFields, useEntityDraft } from "./EntityFields";

interface EntityFormCardProps {
  type: EntityType;
  values: EntityValues;
  initialEdits?: EntityValues;
  onSave: (values: EntityValues) => Promise<unknown>;
  onDirtyChange: (dirty: boolean) => void;
  // Leaves the form; works without edits.
  onCancel: () => void;
}

// Every field of a new record in one card, created with Save.
export function EntityFormCard({ type, values, initialEdits, onSave, onDirtyChange, onCancel }: EntityFormCardProps) {
  const draft = useEntityDraft(type, type.fields, values, initialEdits);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => onDirtyChange(draft.dirty), [draft.dirty, onDirtyChange]);

  async function save() {
    const payload = draft.check(draft.shown);
    if (!payload) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(payload);
      draft.reset();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <TitledCard
      title="Details"
      level={2}
      footer={<CardSaveFooter dirty={draft.dirty} saving={saving} error={saveError} cancelEnabled={!saving} onCancel={onCancel} onSave={save} />}
    >
      <EntityFields type={type} fields={type.fields} values={draft.shown} errors={draft.errors} onChange={draft.edit} columns={2} />
    </TitledCard>
  );
}
