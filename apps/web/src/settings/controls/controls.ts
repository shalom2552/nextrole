import type { SettingDefinition, SettingKind, SettingOfKind } from "@nextrole/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
import type { SettingRowLayout } from "../../components/SettingRow";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { LeadControl } from "./LeadControl";
import { SelectControl, segmentedMax } from "./SelectControl";
import { SwatchControl } from "./SwatchControl";
import { TimeControl } from "./TimeControl";
import type { ControlProps } from "./types";
import { WeekdaysControl } from "./WeekdaysControl";

export const controlByKind: { [K in SettingKind]: (props: ControlProps<SettingOfKind<K>>) => ReactElement } = {
  integer: IntegerControl,
  lead: LeadControl,
  boolean: BooleanControl,
  select: SelectControl,
  swatch: SwatchControl,
  time: TimeControl,
  weekdays: WeekdaysControl,
};

export const saveOnByKind: { [K in SettingKind]: InlineSaveOn } = {
  integer: "commit",
  lead: "change",
  boolean: "change",
  select: "change",
  swatch: "change",
  time: "commit",
  weekdays: "change",
};

const sameList = (a: unknown, b: unknown) => String(a) === String(b);

export const equalsByKind: { [K in SettingKind]?: (a: unknown, b: unknown) => boolean } = { weekdays: sameList };

const fitsBesideLabelOnPhone = 3;

export function layoutOf(definition: SettingDefinition): SettingRowLayout {
  if (definition.kind === "weekdays") return "under-on-phone";
  if (definition.kind !== "select") return "inline";
  const segmented = definition.options.length <= segmentedMax;
  return segmented && definition.options.length > fitsBesideLabelOnPhone ? "under-on-phone" : "wrap";
}
