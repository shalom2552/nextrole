import type { OptionListDefinition } from "@jobtracker/shared";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { OptionListRows } from "./OptionListRows";
import { type OptionListDraft, useOptionListDraft } from "./use-option-list-draft";

export function OptionListEditor({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <TitledCard title={definition.title} hint={definition.hint} level={3} flush>
      <OptionListRows draft={draft} />
    </TitledCard>
  );
}

export function OptionListDialogView({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <DialogViewBody>
      <OptionsCard draft={draft} />
    </DialogViewBody>
  );
}

// A list's options as its sheet shows them, in an "Options" card with their count, wherever the list opens.
export function OptionsCard({ draft }: { draft: OptionListDraft }) {
  return (
    <TitledCard title="Options" level={3} count={draft.rows.length} flush>
      <OptionListRows draft={draft} />
    </TitledCard>
  );
}
