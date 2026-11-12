import type { OptionListDefinition } from "@jobtracker/shared";
import { Button } from "@/components/ui/button";
import { CardSaveFooter } from "../components/CardSaveFooter";
import { DialogViewBody, useDialogView } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

interface OptionListEditorProps {
  definition: OptionListDefinition;
  onDirtyChange?: (slug: string, dirty: boolean) => void;
}

// A list's editor as a card with its own Save, on the Customize page.
export function OptionListEditor({ definition, onDirtyChange }: OptionListEditorProps) {
  const draft = useOptionListDraft(definition, onDirtyChange);

  return (
    <TitledCard
      title={definition.title}
      level={3}
      footer={<CardSaveFooter dirty={draft.dirty} saving={draft.saving} error={draft.error} onCancel={draft.cancel} onSave={draft.save} />}
    >
      <OptionListRows draft={draft} />
    </TitledCard>
  );
}

// A list's editor as a dialog view (from a picker): Save returns to where it was opened; Cancel asks first when edited.
export function OptionListDialogView({ definition }: { definition: OptionListDefinition }) {
  const view = useDialogView();
  const draft = useOptionListDraft(definition, view.markDirty);

  return (
    <DialogViewBody
      footer={
        <>
          <Button variant="outline" onClick={view.cancel}>
            Cancel
          </Button>
          <Button
            disabled={!draft.dirty || draft.saving}
            onClick={async () => {
              if (await draft.save()) view.close();
            }}
          >
            {draft.saving ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-fields">
        <OptionListRows draft={draft} />
        {draft.error && <p className="text-body text-destructive">{draft.error}</p>}
      </div>
    </DialogViewBody>
  );
}
