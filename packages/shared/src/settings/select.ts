import { copy } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
  // Help that holds only while this option is chosen; it replaces the setting's own description then.
  description?: string;
}

export interface SelectSetting<Value extends string = string> extends SettingBase {
  kind: "select";
  options: readonly SelectOption<Value>[];
  default: NoInfer<Value>;
}

export function selectError(definition: SelectSetting, value: unknown): string | null {
  const valid = definition.options.some((option) => option.value === value);
  return valid ? null : copy.app.settings.mustBeOneOfChoices(definition.label);
}
