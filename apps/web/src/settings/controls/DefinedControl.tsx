import type { SettingDefinition } from "@nextrole/shared";
import type { ReactElement } from "react";
import { controlByKind } from "./controls";
import type { ControlProps } from "./types";

type DefinedControlProps = Omit<ControlProps<SettingDefinition>, "value"> & { value: unknown };

export function DefinedControl({ value, ...props }: DefinedControlProps) {
  const Control = controlByKind[props.definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
  return <Control {...props} value={value as never} />;
}
