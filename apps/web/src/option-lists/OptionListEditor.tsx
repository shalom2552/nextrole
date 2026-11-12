import type { OptionListDefinition } from "@jobtracker/shared";
import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useSetListColored } from "./colors";
import { OptionListRows } from "./OptionListRows";
import { useOptionListDraft } from "./use-option-list-draft";

// A list's editor as a card, on the Fields & lists page. Every edit saves at once.
export function OptionListEditor({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);
  const setColored = useSetListColored(definition);
  const toggleId = useId();
  const toggle = definition.color === "palette" && (
    <span className="flex items-center gap-icon-label">
      <label htmlFor={toggleId} className="text-field-label text-muted-foreground">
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

// A list's editor as a dialog view (from a picker). Every edit saves at once; back or close returns.
export function OptionListDialogView({ definition }: { definition: OptionListDefinition }) {
  const draft = useOptionListDraft(definition);

  return (
    <DialogViewBody>
      <OptionListRows draft={draft} />
    </DialogViewBody>
  );
}
