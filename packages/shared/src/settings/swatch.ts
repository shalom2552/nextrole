import { copy } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface Swatch<Value extends string = string> {
  value: Value;
  label: string;
  color: { dark: string; light?: string };
}

export interface SwatchSetting<Value extends string = string> extends SettingBase {
  kind: "swatch";
  swatches: readonly Swatch<Value>[];
  default: NoInfer<Value>;
}

export function swatchError(definition: SwatchSetting, value: unknown): string | null {
  const valid = definition.swatches.some((swatch) => swatch.value === value);
  return valid ? null : copy.app.settings.mustBeOneOfColors(definition.label);
}
