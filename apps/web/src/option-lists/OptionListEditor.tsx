import type { OptionListDefinition } from "@nextrole/shared";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { RowsCard } from "../components/RowsCard";
import { TitledCard } from "../components/TitledCard";
import { OptionListRows, type OptionReadout } from "./OptionListRows";
import { type OptionListDraft, useOptionListDraft } from "./use-option-list-draft";

// `untitled` for a section whose own title already names the list.
export function OptionListEditor({ definition, untitled = false, readout }: { definition: OptionListDefinition; untitled?: boolean; readout?: OptionReadout }) {
  const draft = useOptionListDraft(definition);
  const rows = <OptionListRows draft={draft} readout={readout} />;

  if (untitled) return <RowsCard>{rows}</RowsCard>;
  return (
    <TitledCard title={definition.title} hint={definition.hint} level={3} flush>
      {rows}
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
