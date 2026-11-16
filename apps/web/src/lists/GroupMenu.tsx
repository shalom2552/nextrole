import { GroupIcon } from "lucide-react";
import { CheckList } from "./CheckList";
import type { ToolbarMenu, ToolbarMenuProps } from "./ToolbarMenu";

const title = "Group";
const groupBy = "Group by";
const noGrouping = "No grouping";
// Not a field key, so the none entry cannot collide with a field in the command's value matching.
const noneValue = "~none";

export const groupMenu: ToolbarMenu = {
  id: "group",
  title,
  display: true,
  face: ({ group }, fields) => {
    // Fields are empty while the list loads.
    const label = group === null ? undefined : fields.find((field) => field.key === group)?.label;
    return label === undefined
      ? { icon: GroupIcon, text: title, name: title, value: noGrouping }
      : { icon: GroupIcon, text: title, detail: label, name: `${groupBy} ${label}`, value: label };
  },
  changed: ({ group }, fields) => {
    const label = group === null ? undefined : fields.find((field) => field.key === group)?.label;
    return label === undefined ? null : `grouped by ${label}`;
  },
  Body: GroupBody,
};

// One choice, so the menu closes once it is made.
function GroupBody({ fields, state: { group }, onChange, touch, close }: ToolbarMenuProps) {
  const choices = [
    { value: noneValue, label: noGrouping },
    ...fields.filter((field) => field.grouping !== null).map((field) => ({ value: field.key, label: field.label })),
  ];
  return (
    <CheckList
      label={groupBy}
      choices={choices}
      checked={group ?? noneValue}
      onSelect={(value) => {
        onChange({ group: value === noneValue ? null : value });
        close();
      }}
      touch={touch}
    />
  );
}
