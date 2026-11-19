import { copy, type OptionListDefinition } from "@nextrole/shared";
import type { ReactNode } from "react";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { OptionListRows, type OptionReadout } from "./OptionListRows";
import { type OptionListDraft, useOptionListDraft } from "./use-option-list-draft";

// A list with its own page section (Colors, Stages): the section's title names it, so the card has none. `children`
// go in the card under the rows.
interface OptionListEditorProps {
  definition: OptionListDefinition;
  readout?: OptionReadout;
  children?: ReactNode;
}

export function OptionListEditor({ definition, readout, children }: OptionListEditorProps) {
  const draft = useOptionListDraft(definition);
  return (
    <RowGroup>
      <OptionListRows draft={draft} readout={readout} />
      {children}
    </RowGroup>
  );
}

export function OptionListDialogView({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <DialogViewBody>
      <OptionsGroup draft={draft} />
    </DialogViewBody>
  );
}

// A list's options as its sheet shows them, in an "Options" group, wherever the list opens.
export function OptionsGroup({ draft }: { draft: OptionListDraft }) {
  return (
    <RowGroup title={copy.optionLists.options.title}>
      <OptionListRows draft={draft} />
    </RowGroup>
  );
}
