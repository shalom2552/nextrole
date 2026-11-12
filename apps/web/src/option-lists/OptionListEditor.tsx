import type { OptionListDefinition } from "@jobtracker/shared";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CardSaveFooter } from "../components/CardSaveFooter";
import { DialogViewBody, useDialogView } from "../components/ResponsiveDialog";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

interface OptionListEditorProps {
  definition: OptionListDefinition;
  onDirtyChange?: (slug: string, dirty: boolean) => void;
}

// A list's editor as a card with its own Save, on the Customize page.
export function OptionListEditor({ definition, onDirtyChange }: OptionListEditorProps) {
  const draft = useOptionListDraft(definition, onDirtyChange);
  const headingId = useId();

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle id={headingId} role="heading" aria-level={3} className="text-card-title">
          {definition.title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <OptionListRows draft={draft} />
      </CardContent>
      <CardSaveFooter dirty={draft.dirty} saving={draft.saving} error={draft.error} onCancel={draft.cancel} onSave={draft.save} />
    </Card>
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
      <div className="flex flex-col gap-4">
        <OptionListRows draft={draft} />
        {draft.error && <p className="text-sm text-destructive">{draft.error}</p>}
      </div>
    </DialogViewBody>
  );
}
