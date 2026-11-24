import type { SettingKind, SettingOfKind } from "@nextrole/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
import type { SettingRowLayout } from "../../components/SettingRow";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { SelectControl } from "./SelectControl";
import { SwatchControl } from "./SwatchControl";
import { TimeControl } from "./TimeControl";
import type { ControlProps } from "./types";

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

export const layoutByKind: { [K in SettingKind]: SettingRowLayout } = {
  integer: "inline",
  boolean: "inline",
  select: "wrap",
  swatch: "inline",
  time: "inline",
};
