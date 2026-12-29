import type { SettingDefinition, SettingValue } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";

export type OptionIcons = Readonly<Record<string, LucideIcon>>;

export interface ControlProps<D extends SettingDefinition> {
  id: string;
  name: string;
  label?: string;
  definition: D;
  value: SettingValue<D>;
  invalid: boolean;
  describedBy?: string;
  compact?: boolean;
  icons?: OptionIcons;
  onChange: (value: SettingValue<D>) => void;
}
