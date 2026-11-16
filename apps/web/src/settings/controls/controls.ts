import type { SettingKind, SettingOfKind } from "@jobtracker/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
import type { SettingRowLayout } from "../../components/SettingRow";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { SelectControl } from "./SelectControl";
import { SwatchControl } from "./SwatchControl";
import type { ControlProps } from "./types";

export const controlByKind: { [K in SettingKind]: (props: ControlProps<SettingOfKind<K>>) => ReactElement } = {
  integer: IntegerControl,
  boolean: BooleanControl,
  select: SelectControl,
  swatch: SwatchControl,
};

export const saveOnByKind: { [K in SettingKind]: InlineSaveOn } = {
  integer: "commit",
  boolean: "change",
  select: "change",
  swatch: "change",
};

export const layoutByKind: { [K in SettingKind]: SettingRowLayout } = {
  integer: "inline",
  boolean: "inline",
  select: "wrap",
  swatch: "stack",
};
