import type { BooleanSetting } from "@nextrole/shared";
import { Switch } from "@/components/ui/switch";
import type { ControlProps } from "./types";

export function BooleanControl({ id, label, value, invalid, describedBy, onChange }: ControlProps<BooleanSetting>) {
  return <Switch id={id} aria-label={label} checked={value} aria-invalid={invalid || undefined} aria-describedby={describedBy} onCheckedChange={onChange} />;
}
