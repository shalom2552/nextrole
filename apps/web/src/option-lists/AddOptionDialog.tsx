import { copy, extrasDefaults, maxOptionNameLength, nextColor, type Option, type OptionListDefinition, parseOptionCreate } from "@nextrole/shared";
import { useId, useMemo, useState } from "react";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { SettingRow } from "../components/SettingRow";
import { layoutOf } from "../settings/controls/controls";
import { DefinedControl } from "../settings/controls/DefinedControl";
import { useAddOption, useOptionList, usePalette } from "./api";
import { isColored } from "./colors";
import { NameFormView } from "./NameFormView";
import { PaletteSelect } from "./PalettePicker";

const text = copy.optionLists.addOption;

interface AddOptionDialogProps {
  definition: OptionListDefinition;
  open: boolean;
  onClose: () => void;
  onAdded?: (option: Option) => void;
}

export function AddOptionDialog({ definition, open, onClose, onAdded }: AddOptionDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={copy.optionLists.options.addLabel(definition.labels)}
      description={text.description(definition.labels, definition.title)}
      focusFirstOnPhone
    >
      <AddOptionView definition={definition} onAdded={onAdded} />
    </ResponsiveDialog>
  );
}

function AddOptionView({ definition, onAdded }: Pick<AddOptionDialogProps, "definition" | "onAdded">) {
  const list = useOptionList(definition, { refetchOnMount: false });
  const palette = usePalette();
  const addOption = useAddOption(definition);
  const baseId = useId();
  const colorId = useId();
  const colored = isColored(definition) && definition.color === "palette";
  const extraEntries = Object.entries(definition.extras);
  const [color, setColor] = useState<string | null>(null);
  const [extras, setExtras] = useState<Record<string, unknown>>(() => extrasDefaults(definition));
  const defaultColor = useMemo(
    () =>
      colored && palette.data
        ? nextColor(
            palette.data.map((one) => one.id),
            (list.data ?? []).map((one) => one.color),
          )
        : undefined,
    [colored, palette.data, list.data],
  );
  const pickedColor = color ?? defaultColor ?? null;

  return (
    <NameFormView
      inputName={inputName(definition.slug, "add-option")}
      maxLength={maxOptionNameLength}
      changed={color !== null || extraEntries.some(([key, extra]) => extras[key] !== extra.default)}
      words={{ submit: text.addButton, submitting: text.adding, error: text.error(definition.labels) }}
      check={(name) =>
        parseOptionCreate(
          definition,
          { name, ...(colored && pickedColor && { color: pickedColor }), ...(extraEntries.length > 0 && { extras }) },
          (list.data ?? []).map((option) => option.name),
        )
      }
      write={addOption}
      onDone={(option) => onAdded?.(option)}
    >
      {(clearError) => (
        <>
          {extraEntries.map(([key, extra]) => {
            const extraId = `${baseId}-${key}`;
            return (
              <SettingRow key={key} label={extra.label} htmlFor={extraId} layout={layoutOf(extra)}>
                <DefinedControl
                  id={extraId}
                  name={inputName(definition.slug, key)}
                  definition={extra}
                  value={extras[key] ?? extra.default}
                  invalid={false}
                  onChange={(value) => {
                    setExtras((current) => ({ ...current, [key]: value }));
                    clearError();
                  }}
                />
              </SettingRow>
            );
          })}
          {colored && (
            <SettingRow label={copy.terms.color.title.one} htmlFor={colorId}>
              <PaletteSelect
                id={colorId}
                label={copy.terms.color.title.one}
                value={pickedColor}
                withNone={false}
                onChange={(next) => {
                  if (next) setColor(next);
                  clearError();
                }}
              />
            </SettingRow>
          )}
        </>
      )}
    </NameFormView>
  );
}
