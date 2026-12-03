import { copy, nameRank } from "@nextrole/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { isComposingKey, layerOpen } from "@/lib/key-target";
import { useSharedValue } from "@/lib/shared-value";
import { cn } from "@/lib/utils";
import { Kbd } from "../components/Kbd";
import { MenuRowIcon, PickerCommand, PickerEmpty, PickerItemLines, PickerList, pickerGroup, pickerItem, pickerTwoLines } from "../components/picker/PickerMenu";
import { usePickerHighlight } from "../components/picker/picker-highlight";
import { PickerSearch } from "../components/picker/PickerSearch";
import { SheetBody } from "../components/picker/PickerSurface";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { useBelow } from "../hooks/use-below";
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

function shownGroups(commands: readonly Command[], term: string): ShownGroup[] {
  const typed = term.trim();
  const runnable = commands.filter((command): command is MenuCommand => command.run !== undefined);
  return commandGroups
    .map((group) => {
      const rows = runnable.filter((command) => command.group === group);
      if (typed === "") return { group, rows };
      const ranked = rows.flatMap((command) => {
        const rank = nameRank(command.label, typed);
        return rank === null ? [] : [{ command, rank }];
      });
      return { group, rows: ranked.sort((a, b) => a.rank - b.rank).map(({ command }) => command) };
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

  function choose(command: MenuCommand) {
    if ("act" in command.run) later.current = command.run;
    else run(command.run);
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

function CommandRows({ touch, onChoose }: { touch: boolean; onChoose: (command: MenuCommand) => void }) {
  const commands = useCommands();
  const [search, setSearch] = useState("");
  const groups = useMemo(() => shownGroups(commands, search), [commands, search]);
  const { highlighted, setActive } = usePickerHighlight({ ids: groups.flatMap(({ rows }) => rows.map((command) => command.id)), current: undefined, canCreate: false, failure: false });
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
      <PickerList label={words.title} touch={touch}>
        <PickerEmpty />
        {groups.map(({ group, rows }) => (
          <CommandGroup key={group} heading={groupLabels[group]} className={pickerGroup}>
            {rows.map((command) => (
              <CommandItem
                key={command.id}
                value={command.id}
                aria-keyshortcuts={command.chord && ariaKeys(command.chord, mac)}
                onSelect={() => onChoose(command)}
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
