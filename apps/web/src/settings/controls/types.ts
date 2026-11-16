import type { SettingDefinition, SettingValue } from "@nextrole/shared";

export interface ControlProps<D extends SettingDefinition> {
  id: string;
  name: string;
  definition: D;
  value: SettingValue<D>;
  invalid: boolean;
  describedBy?: string;
  compact?: boolean;
  onChange: (value: SettingValue<D>) => void;
}
