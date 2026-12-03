import { copy, type EntityType, linkableTypeOf, linkableTypes, nameRank, type RecordHit } from "@nextrole/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { isComposingKey, layerOpen } from "@/lib/key-target";
import { useSharedValue } from "@/lib/shared-value";
import { cn } from "@/lib/utils";
import { Kbd } from "../components/Kbd";
import { loadFailure } from "../api/query-client";
import {
  MenuRowIcon,
  PickerCommand,
  PickerEmpty,
  PickerError,
  PickerItemLines,
  PickerList,
  PickerLoading,
  PickerMore,
  PickerRetry,
  pickerGroup,
  pickerItem,
  pickerNote,
  pickerTwoLines,
} from "../components/picker/PickerMenu";
import { pickerValues, usePickerHighlight } from "../components/picker/picker-highlight";
import { PickerSearch } from "../components/picker/PickerSearch";
import { SheetBody } from "../components/picker/PickerSurface";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useRecordSearch } from "../search/api";
import { HitRow, hitValue } from "../search/HitRow";
import { type Command, type CommandGroup as Group, type CommandRun, commandGroups } from "./commands";
import { useCommands } from "./context";
import { ariaKeys, matchesChord, menuChord, menuKeys, onMac } from "./keys";
import { menuOpen } from "./open";
import { useRunCommand } from "./run";

const words = copy.app.commands;

type MenuCommand = Command & { run: CommandRun };

interface ShownGroup {
  group: Group;
  rows: MenuCommand[];
}

function withName(command: MenuCommand, typed: string): MenuCommand[] {
  const { named, run } = command;
  if (!named || "act" in run) return [];
  return [{ ...command, id: `${command.id}:named`, label: copy.common.newNamed(named.thing, typed), run: { ...run, search: () => ({ [named.field]: typed }) } }];
}

function shownGroups(commands: readonly Command[], typed: string): ShownGroup[] {
  const runnable = commands.filter((command): command is MenuCommand => command.run !== undefined);
  return commandGroups
    .map((group) => {
      const rows = runnable.filter((command) => command.group === group);
      if (typed === "") return { group, rows };
      const ranked = rows.flatMap((command) => {
        const rank = command.named ? null : nameRank(command.label, typed);
        return rank === null ? [] : [{ command, rank }];
      });
      const sorted = ranked.sort((a, b) => a.rank - b.rank).map(({ command }) => command);
      return { group, rows: [...rows.flatMap((command) => withName(command, typed)), ...sorted] };
    })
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
      <div className="flex min-h-0 flex-1 flex-col md:h-command-menu md:flex-none">
        <SheetBody slot="command-menu" footer={!touch && <Hints />}>
          <CommandRows touch={touch} onChoose={choose} />
        </SheetBody>
      </div>
    </ResponsiveDialog>
  );
}

const groupLabels: Record<Group, string> = words.groups;

const typeOf = (hit: RecordHit) => linkableTypeOf(hit.type) as EntityType;

function CommandRows({ touch, onChoose }: { touch: boolean; onChoose: (run: CommandRun) => void }) {
  const commands = useCommands();
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const found = useRecordSearch({ q: search, types: linkableTypes, needsTerm: true });
  const searching = typed !== "";
  const hits = searching ? (found.data ?? []) : [];
  const failure = searching ? loadFailure(found) : null;
  const more = searching && found.current && found.hasNextPage;
  const groups = useMemo(() => shownGroups(commands, typed), [commands, typed]);
  const ids = [...(failure ? [pickerValues.retry] : []), ...hits.map(hitValue), ...(more ? [pickerValues.more] : []), ...groups.flatMap(({ rows }) => rows.map((command) => command.id))];
  const { highlighted, setActive } = usePickerHighlight({ ids, current: undefined, canCreate: false, failure: false, rowsFor: `${typed}\n${found.current}` });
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
      {failure && <PickerError error={failure} fallback={copy.common.components.relationPicker.searchError} />}
      <PickerList label={words.title} touch={touch}>
        <PickerEmpty />
        {searching && (
          <CommandGroup heading={words.groups.records} className={pickerGroup}>
            {hits.length === 0 && !found.current && !failure && <PickerLoading label={copy.common.components.relationPicker.searching} />}
            {hits.length === 0 && found.current && <p className={pickerNote}>{copy.common.noMatches}</p>}
            {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
            {hits.map((hit) => (
              <HitRow key={hitValue(hit)} value={hitValue(hit)} type={typeOf(hit)} record={hit.record} touch={touch} onSelect={() => onChoose({ to: recordPath(typeOf(hit), hit.record.id) })} />
            ))}
            {more && <PickerMore touch={touch} loading={found.isFetchingNextPage} onMore={() => void found.fetchNextPage()} />}
          </CommandGroup>
        )}
        {groups.map(({ group, rows }) => (
          <CommandGroup key={group} heading={groupLabels[group]} className={pickerGroup}>
            {rows.map((command) => (
              <CommandItem
                key={command.id}
                value={command.id}
                aria-keyshortcuts={command.chord && ariaKeys(command.chord, mac)}
                onSelect={() => onChoose(command.run)}
                className={cn(pickerItem(touch), command.detail !== undefined && pickerTwoLines)}
              >
                <MenuRowIcon icon={command.icon} />
                <PickerItemLines name={command.label} detail={command.detail} />
                {!touch && command.chord && <Kbd aria-hidden data-slot="command-shortcut" chord={command.chord} />}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </PickerList>
    </PickerCommand>
  );
}

function Hints() {
  return (
    <div className="flex items-center gap-command-hints text-menu-note text-muted-foreground">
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
    </div>
  );
}
