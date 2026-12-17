import { copy, type EntityType, type RecordHit, optionLists, searchTypeOf, searchTypes, viewState, viewTitle, wordsRank } from "@nextrole/shared";
import { ListIcon, type LucideIcon } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { isComposingKey, layerOpen } from "@/lib/key-target";
import { useSharedValue } from "@/lib/shared-value";
import { Kbd } from "../components/Kbd";
import { loadFailure } from "../api/query-client";
import {
  matchesName,
  MenuRowIcon,
  PickerCommand,
  PickerEmpty,
  PickerError,
  PickerItemLines,
  PickerItemName,
  PickerList,
  PickerLoading,
  PickerMore,
  PickerRetry,
  pickerGroup,
  pickerItem,
  pickerNote,
} from "../components/picker/PickerMenu";
import { pickerValues, usePickerHighlight } from "../components/picker/picker-highlight";
import { PickerSearch } from "../components/picker/PickerSearch";
import { SheetBody } from "../components/picker/PickerSurface";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { entityIcon } from "../entities/look";
import { recordPath } from "../entities/paths";
import { viewTypeIcons } from "../lists/ViewTypeSwitch";
import { useListDefinitions } from "../option-lists/api";
import { listEditPath } from "../option-lists/edit-list-action";
import { useEverySavedView } from "../views/api";
import { viewOpening } from "../views/opening";
import { useBelow } from "../hooks/use-below";
import { useScrollEdges } from "../components/scroll-edges";
import { useRecordSearch } from "../search/api";
import { HitRow, hitValue } from "../search/HitRow";
import { type Command, type CommandGroup as Group, type CommandRun, commandGroups, readPrefix, type SearchScope, searchPrefixes, togglePrefix, typePrefixes } from "./commands";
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
      if (!menuOpen.get() && !layerOpen()) menuOpen.set(true);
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
        <CommandBody touch={touch} onChoose={choose} />
      </div>
    </ResponsiveDialog>
  );
}

const typeOf = (hit: RecordHit) => searchTypeOf(hit.type) as EntityType;

interface FoundRow {
  id: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
  run: CommandRun;
}

function useListRows(scope: SearchScope | undefined, typed: string): FoundRow[] {
  const { definitions } = useListDefinitions();
  if (scope?.kind !== "lists" && (scope !== undefined || typed === "")) return [];
  return [...optionLists.filter((list) => list.ownSection), ...definitions]
    .filter((definition) => typed === "" || wordsRank(definition.title, typed) !== null)
    .toSorted((a, b) => a.title.localeCompare(b.title))
    .map((definition) => ({ id: `list:${definition.slug}`, label: definition.title, icon: ListIcon, run: { to: listEditPath(definition) } }));
}

function useViewRows(scope: SearchScope | undefined, typed: string): FoundRow[] {
  const asks = scope?.kind === "views" || (scope === undefined && typed !== "");
  const every = useEverySavedView(asks);
  if (!asks) return [];
  const scoped = scope !== undefined;
  return (every.data ?? []).flatMap(({ type, views }) =>
    views.flatMap((view): FoundRow[] => {
      const label = viewTitle(view);
      const group = type.labels.title.many;
      const found = typed === "" || (scoped ? matchesName("", typed, [label, group]) > 0 : wordsRank(label, typed) !== null);
      if (!found) return [];
      const { to, search } = viewOpening({ view, type });
      return [{ id: `view:${view.id}`, label, detail: group, icon: viewTypeIcons[viewState(view).viewType], run: { to, ...(search && { search: () => search }) } }];
    }),
  );
}

const onlyMin = 2;

function onlyRows(scope: SearchScope | undefined, typed: string) {
  const lower = typed.toLowerCase();
  if (scope !== undefined || lower.length < onlyMin) return [];
  return typePrefixes.filter(({ prefix, type }) => type.labels.title.many.toLowerCase().startsWith(lower) || prefix.startsWith(lower));
}

function FoundItem({ row, touch, onChoose }: { row: FoundRow; touch: boolean; onChoose: (run: CommandRun) => void }) {
  return (
    <CommandItem value={row.id} onSelect={() => onChoose(row.run)} className={pickerItem(touch)}>
      <MenuRowIcon icon={row.icon} />
      {row.detail ? <PickerItemLines name={row.label} detail={row.detail} /> : <PickerItemName name={row.label} />}
    </CommandItem>
  );
}

function CommandBody({ touch, onChoose }: { touch: boolean; onChoose: (run: CommandRun) => void }) {
  const [search, setSearch] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  function choosePrefix(prefix: string) {
    const next = togglePrefix(search, prefix);
    flushSync(() => setSearch(next));
    box.current?.focus();
    box.current?.setSelectionRange(next.length, next.length);
  }

  return (
    <SheetBody slot="command-menu" footer={<Hints touch={touch} active={readPrefix(search).prefix} onPrefix={choosePrefix} />}>
      <CommandRows touch={touch} search={search} setSearch={setSearch} box={box} onChoose={onChoose} />
    </SheetBody>
  );
}

interface CommandRowsProps {
  touch: boolean;
  search: string;
  setSearch: (search: string) => void;
  box: RefObject<HTMLTextAreaElement | null>;
  onChoose: (run: CommandRun) => void;
}

function CommandRows({ touch, search, setSearch, box, onChoose }: CommandRowsProps) {
  const commands = useCommands();
  const { scope, term: typed } = readPrefix(search);
  const typeScope = scope?.kind === "records" ? scope.type : undefined;
  const searching = typeScope !== undefined || (scope === undefined && typed !== "");
  const found = useRecordSearch({ q: searching ? typed : "", types: typeScope ? [typeScope] : searchTypes, needsTerm: typeScope === undefined });
  const hits = searching ? (found.data ?? []) : [];
  const failure = searching ? loadFailure(found) : null;
  const more = searching && found.current && found.hasNextPage;
  const waiting = searching && !found.current;
  const commandsShown = scope === undefined || scope.kind === "commands";
  const only = scope?.kind === "commands" ? scope.group : undefined;
  const groups = useMemo(() => (commandsShown ? shownGroups(commands, typed, only, !waiting) : []), [commandsShown, commands, typed, only, waiting]);
  const lists = useListRows(scope, typed);
  const views = useViewRows(scope, typed);
  const narrows = onlyRows(scope, typed);
  const named = hits.filter((hit) => hit.named);
  const inText = hits.filter((hit) => !hit.named);
  const moreInText = more && inText.length > 0;
  const nothingElse = groups.length === 0 && lists.length === 0 && views.length === 0 && narrows.length === 0;
  const recordsShown = searching && (named.length > 0 || !found.current || failure !== null || (hits.length === 0 && nothingElse) || (more && !moreInText));
  const rest = [
    ...lists.map((row) => row.id),
    ...views.map((row) => row.id),
    ...groups.flatMap(({ rows }) => rows.map((command) => command.id)),
    ...narrows.map(({ prefix }) => prefix),
    ...(waiting ? [] : inText.map(hitValue)),
    ...(moreInText ? [pickerValues.more] : []),
  ];
  const { highlighted, setActive } = usePickerHighlight({
    ids: named.map(hitValue),
    waiting,
    current: undefined,
    more: more && !moreInText,
    canCreate: false,
    failure: failure !== null,
    rest,
    rowsFor: `${search}\n${found.current}`,
  });
  const mac = onMac();
  const hitRow = (hit: RecordHit) => (
    <HitRow key={hitValue(hit)} value={hitValue(hit)} type={typeOf(hit)} record={hit.record} old={waiting} touch={touch} onSelect={() => onChoose({ to: recordPath(typeOf(hit), hit.record.id) })} />
  );
  const moreRow = <PickerMore touch={touch} loading={found.isFetchingNextPage} onMore={() => void found.fetchNextPage()} />;
  return (
    <PickerCommand label={words.title} shouldFilter={false} value={highlighted} onValueChange={setActive}>
      <div data-slot="command-search" className="relative flex shrink-0 flex-col">
        <PickerSearch ref={box} value={search} onValueChange={setSearch} name={inputName("commands", "search")} label={words.title} placeholder={words.placeholder} />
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
            {named.map(hitRow)}
            {more && !moreInText && moreRow}
          </CommandGroup>
        )}
        {lists.length > 0 && (
          <CommandGroup heading={words.groups.lists} className={pickerGroup}>
            {lists.map((row) => (
              <FoundItem key={row.id} row={row} touch={touch} onChoose={onChoose} />
            ))}
          </CommandGroup>
        )}
        {views.length > 0 && (
          <CommandGroup heading={words.groups.views} className={pickerGroup}>
            {views.map((row) => (
              <FoundItem key={row.id} row={row} touch={touch} onChoose={onChoose} />
            ))}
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
        {narrows.length > 0 && (
          <CommandGroup heading={words.groups.only} className={pickerGroup}>
            {narrows.map(({ prefix, type }) => (
              <CommandItem key={prefix} value={prefix} onSelect={() => setSearch(`${prefix} `)} className={pickerItem(touch)}>
                <MenuRowIcon icon={entityIcon(type)} />
                <PickerItemName name={words.only(type.labels.title.many)} />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {searching && inText.length > 0 && (
          <CommandGroup heading={words.groups.inText} className={pickerGroup}>
            {inText.map(hitRow)}
            {moreInText && moreRow}
          </CommandGroup>
        )}
      </PickerList>
    </PickerCommand>
  );
}

function PhonePrefixes({ active, onPrefix }: { active?: string; onPrefix: (prefix: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(row);
  return (
    <div
      ref={row}
      data-slot="command-prefixes"
      data-more={more}
      onScroll={measure}
      className="edge-fade flex min-w-0 gap-keys overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] pointer-coarse:-mx-[calc(var(--spacing-keys)/2)] pointer-coarse:-my-[calc((var(--spacing-button-hit)-var(--spacing-key))/2)] pointer-coarse:gap-0"
    >
      {searchPrefixes.map(({ prefix, label }) => (
        <button
          key={prefix}
          type="button"
          aria-label={label}
          aria-pressed={prefix === active}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPrefix(prefix)}
          className="group flex shrink-0 rounded-key pointer-coarse:px-[calc(var(--spacing-keys)/2)] pointer-coarse:py-[calc((var(--spacing-button-hit)-var(--spacing-key))/2)]"
        >
          <Kbd typed={prefix} className="group-aria-pressed:border-primary group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground" />
        </button>
      ))}
    </div>
  );
}

function Hints({ touch, active, onPrefix }: { touch: boolean; active?: string; onPrefix: (prefix: string) => void }) {
  if (touch) {
    return (
      <div className="flex min-w-0 items-center text-menu-note text-muted-foreground">
        <PhonePrefixes active={active} onPrefix={onPrefix} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-command-hints text-menu-note text-muted-foreground">
      <span className="flex gap-keys">
        {commandGroups.map(({ id, prefix }) => (
          <Kbd key={id} typed={prefix} />
        ))}
      </span>
      <span className="flex items-center gap-icon-label">
        <span className="flex gap-keys">
          <Kbd chord={menuKeys.up} />
          <Kbd chord={menuKeys.down} />
          <Kbd chord={menuKeys.ctrlUp} />
          <Kbd chord={menuKeys.ctrlDown} />
        </span>
        {words.hints.move}
      </span>
      <span className="flex items-center gap-icon-label">
        <Kbd chord={menuKeys.run} />
        {words.hints.run}
      </span>
      <span className="flex items-center gap-icon-label">
        <Kbd chord={menuKeys.close} />
        {copy.common.close}
      </span>
    </div>
  );
}
