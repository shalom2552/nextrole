import type { OptionListDefinition } from "@jobtracker/shared";
import { type ReactNode, useId } from "react";
import { Switch } from "@/components/ui/switch";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useSetListColored } from "./colors";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

export function OptionListEditor({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);
  const setColored = useSetListColored(definition);
  const toggleId = useId();
  const toggle = definition.color === "palette" && (
    <span className="flex items-center gap-icon-label">
      <label htmlFor={toggleId} className="text-field-label text-faint">
        Color
      </label>
      <Switch id={toggleId} checked={draft.colored} onCheckedChange={setColored} />
    </span>
  );

  return (
    <TitledCard title={definition.title} hint={definition.hint} level={3} flush control={toggle}>
      <OptionListRows draft={draft} />
    </TitledCard>
  );
}

export function OptionListDialogView({ definition, header, after, footer }: { definition: OptionListDefinition; header?: ReactNode; after?: ReactNode; footer?: ReactNode }) {
  const draft = useOptionListDraft(definition);

  return (
    <DialogViewBody footer={footer}>
      {header}
      <OptionListRows draft={draft} />
      {after}
    </DialogViewBody>
  );
}
