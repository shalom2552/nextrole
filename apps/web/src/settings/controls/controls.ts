import type { SettingKind, SettingOfKind } from "@jobtracker/shared";
import type { ReactElement } from "react";
import type { InlineSaveOn } from "../../components/InlineField";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { SelectControl } from "./SelectControl";
import type { ControlProps } from "./types";

export const controlByKind: { [K in SettingKind]: (props: ControlProps<SettingOfKind<K>>) => ReactElement } = {
  integer: IntegerControl,
  boolean: BooleanControl,
  select: SelectControl,
};

// How each kind saves when edited in place (`InlineField`): a typed number on Enter or leaving it, a choice at once.
export const saveOnByKind: { [K in SettingKind]: InlineSaveOn } = {
  integer: "commit",
  boolean: "change",
  select: "change",
};
