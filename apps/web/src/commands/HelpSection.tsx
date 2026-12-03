import { copy, entityTypes } from "@nextrole/shared";
import { type ReactNode, useId } from "react";
import { GroupBand } from "../components/GroupBand";
import { Kbd } from "../components/Kbd";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { type Command, commandGroups } from "./commands";
import { useCommands } from "./context";

export const shortcutsPart = "keyboard-shortcuts";

const help = copy.app.settings.helpPage;

function fromRecordTips(commands: readonly Command[]) {
  return commands.flatMap(({ id, label, chord, run }) => {
    if (!run || !("to" in run) || !run.from) return [];
    const from = run.from;
    const things = entityTypes.filter((type) => from({ type: type.slug, id: type.slug }) !== undefined).map((type) => type.labels.title.one);
    return [
      <SettingRow key={id} label={help.fromRecord(things, label)}>
        {chord && <Kbd chord={chord} />}
      </SettingRow>,
    ];
  });
}

function KeyBand({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="border-t first:border-t-0">
      <GroupBand className="px-card">
        <h4 id={headingId} className="truncate text-group">
          {title}
        </h4>
      </GroupBand>
      {children}
    </section>
  );
}

export function HelpSection() {
  const commands = useCommands();
  const named = commands.find((command) => command.named)?.named;
  const bands = [
    ...commandGroups.map(({ id, heading }) => ({ id, title: heading, rows: commands.filter((command) => command.chord && !command.listed && command.group === id) })),
    { id: "keys", title: help.otherKeys, rows: commands.filter((command) => command.listed) },
  ];
  return (
    <>
      <RowGroup title={copy.app.settings.search}>
        {commandGroups.map(({ id, prefix, lists, example }) => (
          <SettingRow
            key={id}
            label={lists}
            description={
              <>
                <Kbd typed={example.typed} /> {help.finds(example.finds)}
              </>
            }
          >
            <Kbd typed={prefix} />
          </SettingRow>
        ))}
      </RowGroup>
      <RowGroup title={help.tips}>
        <SettingRow label={help.words} />
        {named && <SettingRow label={help.named(copy.common.newNamed(named.thing, help.typedName))} />}
        {fromRecordTips(commands)}
        <SettingRow label={help.singleKeys} />
      </RowGroup>
      <RowGroup id={shortcutsPart} title={copy.app.settings.keyboardShortcuts}>
        {bands.map(({ id, title, rows }) => (
          <KeyBand key={id} title={title}>
            {rows.map((command) => (
              <SettingRow key={command.id} label={command.label}>
                {command.chord && <Kbd chord={command.chord} />}
              </SettingRow>
            ))}
          </KeyBand>
        ))}
      </RowGroup>
    </>
  );
}
