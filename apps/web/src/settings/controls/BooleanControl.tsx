import type { BooleanSetting } from "@jobtracker/shared";
import { Switch } from "@/components/ui/switch";
import type { ControlProps } from "./types";

export function BooleanControl({ id, value, invalid, describedBy, onChange }: ControlProps<BooleanSetting>) {
  return (
    <Switch
      id={id}
      checked={value}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onCheckedChange={onChange}
    />
  );
}
