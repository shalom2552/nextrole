import type { OptionListDefinition } from "@jobtracker/shared";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

// A list's editor as a card, on the Fields & lists page. Every edit saves at once.
export function OptionListEditor({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <TitledCard title={definition.title} level={3} flush>
      <OptionListRows draft={draft} />
    </TitledCard>
  );
}

// A list's editor as a dialog view (from a picker). Every edit saves at once; back or close returns.
export function OptionListDialogView({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <DialogViewBody>
      <OptionListRows draft={draft} />
    </DialogViewBody>
  );
}
