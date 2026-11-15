import type { OptionListDefinition } from "@jobtracker/shared";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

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
      <OptionListRows draft={draft} />
    </DialogViewBody>
  );
}
