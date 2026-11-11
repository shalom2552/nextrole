import type { SettingKind, SettingOfKind } from "@jobtracker/shared";
import type { ReactElement } from "react";
import { BooleanControl } from "./BooleanControl";
import { IntegerControl } from "./IntegerControl";
import { SelectControl } from "./SelectControl";
import type { ControlProps } from "./types";

export const controlByKind: { [K in SettingKind]: (props: ControlProps<SettingOfKind<K>>) => ReactElement } = {
  integer: IntegerControl,
  boolean: BooleanControl,
  select: SelectControl,
};
