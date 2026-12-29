import { copy, entityTypes } from "@nextrole/shared";
import { type ReactNode, useId } from "react";
import { GroupBand } from "../components/GroupBand";
import { Kbd } from "../components/Kbd";
import { SectionDescription } from "../components/page-parts";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { type Command, commandGroups, searchPrefixes } from "./commands";
import { useCommands } from "./context";
import { shortcutsPart } from "../settings/layout";

const help = copy.app.settings.helpPage;

function fromRecordTips(commands: readonly Command[]) {
  return commands.flatMap(({ id, label, chord, run }) => {
    if (!run || !("to" in run) || !run.from) return [];
    const from = run.from;
    const things = entityTypes.filter((type) => from({ type: type.slug, id: type.slug }) !== undefined).map((type) => type.labels.title.one);
    return [
      <li key={id}>
        {help.fromRecord(things, label)} {chord && <Kbd chord={chord} />}
      </li>,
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
  const tipsId = useId();
  const bands = [
    { id: "keys", title: help.otherKeys, rows: commands.filter((command) => command.listed) },
    ...commandGroups.map(({ id, heading }) => ({ id, title: heading, rows: commands.filter((command) => command.chord && !command.listed && command.group === id) })),
  ];
  return (
    <>
      <RowGroup title={copy.app.settings.search} description={help.searchAbout}>
        {searchPrefixes.map(({ prefix, label, example }) => (
          <SettingRow
            key={prefix}
            label={label}
            description={
              example && (
                <>
                  <Kbd typed={example.typed} /> {help.finds(example.finds)}
                </>
              )
            }
          >
            <Kbd typed={prefix} />
          </SettingRow>
        ))}
      </RowGroup>
      <RowGroup id={shortcutsPart} title={copy.app.settings.keyboardShortcuts} description={help.keysAbout}>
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
      <section aria-labelledby={tipsId} className="flex flex-col gap-label">
        <div className="flex flex-col gap-chips">
          <h3 id={tipsId} className="text-group-title">
            {help.tips}
          </h3>
          <SectionDescription>{help.tipsAbout}</SectionDescription>
        </div>
        <ul className="flex list-disc flex-col gap-chips pl-card text-body">
          <li>{help.words}</li>
          {named && <li>{help.named(copy.common.newNamed(named.thing, help.typedName))}</li>}
          {fromRecordTips(commands)}
          <li>{help.singleKeys}</li>
        </ul>
      </section>
    </>
  );
}
