import type { EntityType, EntityValues, EntityWriteMode } from "@jobtracker/shared";
import { useEffect, useState } from "react";
import type { Action } from "../components/Actions";
import { CardSaveFooter } from "../components/CardSaveFooter";
import { TitledCard } from "../components/TitledCard";
import { EntityFields, useEntityDraft } from "./EntityFields";

interface EntityFormCardProps {
  type: EntityType;
  // "create" sends every field; "update" sends only the fields that changed.
  mode: EntityWriteMode;
  values: EntityValues;
  initialEdits?: EntityValues;
  onSave: (values: EntityValues) => Promise<unknown>;
  onDirtyChange: (dirty: boolean) => void;
  // Replaces Cancel's reset, and works without edits: for pages Cancel leaves.
  onCancel?: () => void;
  actions?: readonly Action[];
}

// Every field of a record in one card, saved with Save.
export function EntityFormCard({ type, mode, values, initialEdits, onSave, onDirtyChange, onCancel, actions }: EntityFormCardProps) {
  const draft = useEntityDraft(type, type.fields, values, initialEdits);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => onDirtyChange(draft.dirty), [draft.dirty, onDirtyChange]);
  // Closing the card (Cancel or Save on a record's page) drops its edits.
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  function cancel() {
    if (onCancel) return onCancel();
    draft.reset();
    setSaveError(null);
  }

  async function save() {
    const payload = draft.check(mode === "create" ? draft.shown : draft.changed, mode);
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
      actions={actions}
      footer={
        <CardSaveFooter
          dirty={draft.dirty}
          saving={saving}
          error={saveError}
          cancelEnabled={onCancel ? !saving : undefined}
          onCancel={cancel}
          onSave={save}
        />
      }
    >
      <EntityFields fields={type.fields} values={draft.shown} errors={draft.errors} onChange={draft.edit} columns={2} />
    </TitledCard>
  );
}
