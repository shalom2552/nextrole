import { copy } from "@nextrole/shared";
import { Kbd } from "../components/Kbd";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { commandGroups } from "./commands";
import { useCommands } from "./context";

export const shortcutsPart = "keyboard-shortcuts";

export function HelpSection() {
  const commands = useCommands();
  return (
    <>
      <RowGroup title={copy.app.settings.search}>
        {commandGroups.map(({ id, prefix, lists }) => (
          <SettingRow key={id} label={lists}>
            <Kbd typed={prefix} />
          </SettingRow>
        ))}
      </RowGroup>
      <RowGroup id={shortcutsPart} title={copy.app.settings.keyboardShortcuts}>
        {commands.map(
          (command) =>
            command.chord && (
              <SettingRow key={command.id} label={command.label}>
                <Kbd chord={command.chord} />
              </SettingRow>
            ),
        )}
      </RowGroup>
    </>
  );
}
