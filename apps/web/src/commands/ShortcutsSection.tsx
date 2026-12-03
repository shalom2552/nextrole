import { copy } from "@nextrole/shared";
import { Kbd } from "../components/Kbd";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { commandGroups } from "./commands";
import { useCommands } from "./context";

export function ShortcutsSection() {
  const commands = useCommands();
  return commandGroups.map((group) => {
    const keyed = commands.filter((command) => command.group === group && command.chord);
    if (keyed.length === 0) return null;
    return (
      <RowGroup key={group} title={copy.app.commands.groups[group]}>
        {keyed.map((command) => (
          <SettingRow key={command.id} label={command.label}>
            {command.chord && <Kbd chord={command.chord} />}
          </SettingRow>
        ))}
      </RowGroup>
    );
  });
}
