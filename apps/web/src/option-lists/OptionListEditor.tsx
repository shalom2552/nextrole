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

function ColorRow({ definition }: { definition: OptionListDefinition }) {
  const setColored = useSetListColored(definition);
  return <SwitchRow label={copy.terms.color.title.one} value={isColored(definition)} onSave={setColored} />;
}

export function OptionsGroup({ draft, topRows }: { draft: OptionListDraft; topRows?: ReactNode }) {
  const showColor = hasColorSwitch(draft.definition);
  return (
    <div className="flex flex-col gap-cards">
      {(showColor || topRows) && (
        <RowGroup>
          {showColor && <ColorRow definition={draft.definition} />}
          {topRows}
        </RowGroup>
      )}
      <RowGroup title={copy.optionLists.options.title} count={draft.rows.length}>
        <OptionListRows draft={draft} />
      </RowGroup>
    </div>
  );
}
