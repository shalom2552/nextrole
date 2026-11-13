import type { SettingKind, SettingOfKind } from "@jobtracker/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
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

// "stack": a control too wide to share a narrow row with its label goes under it once the rail sits above the panel.
export type SettingRowLayout = "inline" | "stack";

export const layoutByKind: { [K in SettingKind]: SettingRowLayout } = {
  integer: "inline",
  boolean: "inline",
  select: "inline",
  swatch: "stack",
};
