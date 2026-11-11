import type { SettingDefinition, SettingValue } from "@jobtracker/shared";

export interface ControlProps<D extends SettingDefinition> {
  id: string;
  definition: D;
  value: SettingValue<D>;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: SettingValue<D>) => void;
}
