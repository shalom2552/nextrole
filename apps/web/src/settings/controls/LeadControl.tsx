import type { LeadSetting } from "@nextrole/shared";
import { LeadField } from "../../components/LeadField";
import type { ControlProps } from "./types";

export function LeadControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<LeadSetting>) {
  return (
    <LeadField
      id={id}
      name={name}
      label={definition.label}
      value={value}
      layout="bare"
      foldsOnPhone={false}
      invalid={invalid}
      describedBy={describedBy}
      className="w-input-choice max-md:w-full"
      onSave={(lead) => lead !== null && onChange(lead)}
    />
  );
}
