import { copy, hasColorSwitch, type OptionListDefinition } from "@nextrole/shared";
import type { ReactNode } from "react";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SwitchRow } from "../components/SwitchRow";
import { useCurrentDefinition } from "./api";
import { isColored, useSetListColored } from "./colors";
import { OptionListRows, type OptionReadout } from "./OptionListRows";
import { type OptionListDraft, useOptionListDraft } from "./use-option-list-draft";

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
  const draft = useOptionListDraft(useCurrentDefinition(definition));

  return (
    <DialogViewBody>
      <OptionsGroup draft={draft} />
    </DialogViewBody>
  );
}

function ColorGroup({ definition }: { definition: OptionListDefinition }) {
  const setColored = useSetListColored(definition);
  return (
    <RowGroup>
      <SwitchRow label={copy.terms.color.title.one} description={copy.optionLists.sheet.colorDescription} value={isColored(definition)} onSave={setColored} />
    </RowGroup>
  );
}

export function OptionsGroup({ draft, children }: { draft: OptionListDraft; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-cards">
      {hasColorSwitch(draft.definition) && <ColorGroup definition={draft.definition} />}
      <RowGroup title={copy.optionLists.options.title} foldCount={draft.rows.length}>
        <OptionListRows draft={draft} />
      </RowGroup>
      {children}
    </div>
  );
}
