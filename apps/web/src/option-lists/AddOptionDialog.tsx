import { copy, extrasDefaults, maxOptionNameLength, nextColor, type Option, type OptionListDefinition, parseOptionCreate, type SettingDefinition } from "@nextrole/shared";
import { type ReactElement, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, failureMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { controlByKind, layoutOf } from "../settings/controls/controls";
import type { ControlProps } from "../settings/controls/types";
import { useAddOption, useOptionList, usePalette } from "./api";
import { isColored } from "./colors";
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
  const palette = usePalette({ refetchOnMount: false });
  const addOption = useAddOption(definition);
  const view = useDialogView();
  const formId = useId();
  const nameId = useId();
  const colorId = useId();
  const errorId = useId();
  const colored = isColored(definition) && definition.color === "palette";
  const extraEntries = Object.entries(definition.extras);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [extras, setExtras] = useState<Record<string, unknown>>(() => extrasDefaults(definition));
  const [error, setError] = useState<string | null>(null);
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
  const extrasChanged = extraEntries.some(([key, extra]) => extras[key] !== extra.default);
  useDialogDraft(name !== "" || color !== null || extrasChanged);

  async function submit() {
    if (addOption.isPending) return;
    const payload = {
      name,
      ...(colored && pickedColor ? { color: pickedColor } : {}),
      ...(extraEntries.length > 0 ? { extras } : {}),
    };
    const checked = parseOptionCreate(
      definition,
      payload,
      (list.data ?? []).map((option) => option.name),
    );
    if (!checked.ok) return setError(checked.message);
    try {
      const { data } = await addOption.mutateAsync(checked.value);
      view.close();
      onAdded?.(data);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? failure.message : failureMessage(failure, text.error(definition.labels)));
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={addOption.isPending}>
            {addOption.isPending ? text.adding : text.addButton}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <RowGroup>
          <SettingRow label={copy.optionLists.name} htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName(definition.slug, "add-option")}
              autoFocus
              maxLength={maxOptionNameLength}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            {error && (
              <ErrorText id={errorId} className="mt-label">
                {error}
              </ErrorText>
            )}
          </SettingRow>
          {extraEntries.map(([key, extra]) => {
            const Control = controlByKind[extra.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
            const extraId = `${formId}-${key}`;
            return (
              <SettingRow key={key} label={extra.label} htmlFor={extraId} layout={layoutOf(extra)}>
                <Control
                  id={extraId}
                  name={inputName(definition.slug, key)}
                  definition={extra}
                  value={(extras[key] ?? extra.default) as never}
                  invalid={false}
                  onChange={(value) => {
                    setExtras((current) => ({ ...current, [key]: value }));
                    setError(null);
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
                  setError(null);
                }}
              />
            </SettingRow>
          )}
        </RowGroup>
      </form>
    </DialogViewBody>
  );
}
