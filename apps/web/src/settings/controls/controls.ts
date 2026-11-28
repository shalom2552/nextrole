import type { SettingDefinition, SettingKind, SettingOfKind } from "@nextrole/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
import type { SettingRowLayout } from "../../components/SettingRow";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { SelectControl, segmentedMax } from "./SelectControl";
import { SwatchControl } from "./SwatchControl";
import { TimeControl } from "./TimeControl";
import type { ControlProps, OptionIcons } from "./types";

export const controlByKind: { [K in SettingKind]: (props: ControlProps<SettingOfKind<K>>) => ReactElement } = {
  integer: IntegerControl,
  boolean: BooleanControl,
  select: SelectControl,
  swatch: SwatchControl,
  time: TimeControl,
};

export const saveOnByKind: { [K in SettingKind]: InlineSaveOn } = {
  integer: "commit",
  boolean: "change",
  select: "change",
  swatch: "change",
  time: "commit",
};

const fitsBesideLabelOnPhone = 3;

export function layoutOf(definition: SettingDefinition, icons?: OptionIcons): SettingRowLayout {
  if (definition.kind !== "select") return "inline";
  const segmented = definition.options.length <= segmentedMax;
  return segmented && (icons !== undefined || definition.options.length > fitsBesideLabelOnPhone) ? "under-on-phone" : "wrap";
}
