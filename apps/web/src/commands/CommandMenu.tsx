import { copy, type EntityType, type RecordHit, searchTypeOf, searchTypes, wordsRank } from "@nextrole/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { isComposingKey, layerOpen } from "@/lib/key-target";
import { useSharedValue } from "@/lib/shared-value";
import { Kbd } from "../components/Kbd";
import { loadFailure } from "../api/query-client";
import {
  MenuRowIcon,
  PickerCommand,
  PickerEmpty,
  PickerError,
  PickerItemName,
  PickerList,
  PickerLoading,
  PickerMore,
  PickerRetry,
  pickerGroup,
  pickerItem,
  pickerNote,
} from "../components/picker/PickerMenu";
import { usePickerHighlight } from "../components/picker/picker-highlight";
import { PickerSearch } from "../components/picker/PickerSearch";
import { SheetBody } from "../components/picker/PickerSurface";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useRecordSearch } from "../search/api";
import { HitRow, hitValue } from "../search/HitRow";
import { type Command, type CommandGroup as Group, type CommandRun, commandGroups, readPrefix } from "./commands";
import { useCommands } from "./context";
import { ariaKeys, matchesChord, onMac } from "@/lib/chord";
import { menuChord, menuKeys } from "./keys";
import { menuOpen } from "./open";
import { useRunCommand } from "./run";

const words = copy.app.commands;

type MenuCommand = Command & { run: CommandRun };

interface ShownGroup {
  group: Group;
  heading: string;
  rows: MenuCommand[];
}

function withName(command: MenuCommand, typed: string): MenuCommand[] {
  const { named, run } = command;
  if (!named || "act" in run) return [];
  return [{ ...command, id: `${command.id}:named`, label: copy.common.newNamed(named.thing, typed), run: { ...run, search: () => ({ [named.field]: typed }) } }];
}

function shownGroups(commands: readonly Command[], typed: string, only: Group | undefined, settled: boolean): ShownGroup[] {
  const runnable = commands.filter((command): command is MenuCommand => command.run !== undefined);
  const groups = commandGroups
    .filter(({ id }) => only === undefined || id === only)
    .map(({ id, heading }) => {
      const rows = runnable.filter((command) => command.group === id);
      const namesLast = typed !== "" && rows.some((command) => command.named);
      if (typed === "") return { group: id, heading, rows, namesLast };
      const ranked = rows.flatMap((command) => {
        const rank = wordsRank(command.label, typed);
        return rank === null ? [] : [{ command, rank }];
      });
      const sorted = ranked.sort((a, b) => a.rank - b.rank).map(({ command }) => command);
      const named = settled ? rows.flatMap((command) => withName(command, typed)) : [];
      return { group: id, heading, rows: [...sorted, ...named], namesLast };
    });
  return groups
    .toSorted((a, b) => Number(a.namesLast) - Number(b.namesLast))
    .map(({ group, heading, rows }) => ({ group, heading, rows }))
    .filter(({ rows }) => rows.length > 0);
}

function useMenuKey() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!matchesChord(event, menuChord) || event.repeat || isComposingKey(event)) return;
      event.preventDefault();
      if (menuOpen.get()) menuOpen.set(false);
      else if (!layerOpen()) menuOpen.set(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      menuOpen.set(false);
    };
  }, []);
}

export function CommandMenu() {
  const open = useSharedValue(menuOpen);
  const touch = useBelow("md");
  const run = useRunCommand();
  const later = useRef<CommandRun | null>(null);
  useMenuKey();

  function choose(chosen: CommandRun) {
    if ("act" in chosen) later.current = chosen;
    else run(chosen);
    menuOpen.set(false);
  }

  function afterClose() {
    const next = later.current;
    later.current = null;
    if (next) run(next);
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={menuOpen.set} title={words.title} bare backToField focusFirstOnPhone afterClose={afterClose}>
      <div className="flex min-h-0 flex-1 flex-col md:h-command-menu md:flex-initial">
        <SheetBody slot="command-menu" footer={<Hints touch={touch} />}>
          <CommandRows touch={touch} onChoose={choose} />
        </SheetBody>
      </div>
    </ResponsiveDialog>
  );
}

const typeOf = (hit: RecordHit) => searchTypeOf(hit.type) as EntityType;

function CommandRows({ touch, onChoose }: { touch: boolean; onChoose: (run: CommandRun) => void }) {
  const commands = useCommands();
  const [search, setSearch] = useState("");
  const { group: only, term: typed } = readPrefix(search);
  const found = useRecordSearch({ q: only ? "" : search, types: searchTypes, needsTerm: true });
  const searching = !only && typed !== "";
  const hits = searching ? (found.data ?? []) : [];
  const failure = searching ? loadFailure(found) : null;
  const more = searching && found.current && found.hasNextPage;
  const waiting = searching && !found.current;
  const groups = useMemo(() => shownGroups(commands, typed, only, !waiting), [commands, typed, only, waiting]);
  const recordsShown = searching && (hits.length > 0 || !found.current || failure !== null || groups.length === 0);
  const rest = groups.flatMap(({ rows }) => rows.map((command) => command.id));
  const { highlighted, setActive } = usePickerHighlight({
    ids: hits.map(hitValue),
    waiting,
    current: undefined,
    more,
    canCreate: false,
    failure: failure !== null,
    rest,
    rowsFor: `${typed}\n${found.current}`,
  });
  const mac = onMac();
  return (
    <PickerCommand label={words.title} shouldFilter={false} vimBindings={false} value={highlighted} onValueChange={setActive}>
      <div data-slot="command-search" className="relative flex shrink-0 flex-col">
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("commands", "search")} label={words.title} placeholder={words.placeholder} />
        {!touch && (
          <span className="pointer-events-none absolute -top-menu-pad end-picker-item-x bottom-menu-pad flex items-center">
            <Kbd aria-hidden chord={menuKeys.close} />
          </span>
        )}
      </div>
      {failure && <PickerError error={failure} title={copy.common.components.relationPicker.searchError} />}
      <PickerList label={words.title} touch={touch}>
        {!waiting && <PickerEmpty />}
        {recordsShown && (
          <CommandGroup heading={words.groups.records} className={pickerGroup}>
            {waiting && !failure && <PickerLoading label={copy.common.components.relationPicker.searching} />}
            {hits.length === 0 && found.current && <p className={pickerNote}>{copy.common.noMatches}</p>}
            {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
            {hits.map((hit) => (
              <HitRow
                key={hitValue(hit)}
                value={hitValue(hit)}
                type={typeOf(hit)}
                record={hit.record}
                old={waiting}
                touch={touch}
                onSelect={() => onChoose({ to: recordPath(typeOf(hit), hit.record.id) })}
              />
            ))}
            {more && <PickerMore touch={touch} loading={found.isFetchingNextPage} onMore={() => void found.fetchNextPage()} />}
          </CommandGroup>
        )}
        {groups.map(({ group, heading, rows }) => (
          <CommandGroup key={group} heading={heading} className={pickerGroup}>
            {rows.map((command) => (
              <CommandItem key={command.id} value={command.id} aria-keyshortcuts={command.chord && ariaKeys(command.chord, mac)} onSelect={() => onChoose(command.run)} className={pickerItem(touch)}>
                <MenuRowIcon icon={command.icon} />
                <PickerItemName name={command.label} />
                {!touch && command.chord && <Kbd aria-hidden data-slot="command-shortcut" chord={command.chord} className="ms-auto" />}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </PickerList>
    </PickerCommand>
  );
}

function Hints({ touch }: { touch: boolean }) {
  return (
    <div className="flex items-center gap-command-hints text-menu-note text-muted-foreground">
      <span className="flex gap-keys">
        {commandGroups.map(({ id, prefix }) => (
          <Kbd key={id} typed={prefix} />
        ))}
      </span>
      {!touch && (
        <>
          <span className="flex items-center gap-icon-label">
            <span className="flex gap-keys">
              <Kbd chord={menuKeys.up} />
              <Kbd chord={menuKeys.down} />
            </span>
            {words.hints.move}
          </span>
          <span className="flex items-center gap-icon-label">
            <Kbd chord={menuKeys.run} />
            {words.hints.run}
          </span>
          <span className="flex items-center gap-icon-label">
            <Kbd chord={menuChord} />
            {copy.common.close}
          </span>
        </>
      )}
    </div>
  );
}
