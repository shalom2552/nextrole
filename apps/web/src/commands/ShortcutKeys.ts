import { useEffect } from "react";
import type { Command, CommandRun } from "./commands";
import { useCommands } from "./context";
import { type Chord, matchesChord } from "@/lib/chord";
import { singleKeyAllowed } from "./keys";
import { useRunCommand } from "./run";

type KeyedCommand = Command & { run: CommandRun; chord: Chord };

const heardHere = (command: Command): command is KeyedCommand => command.run !== undefined && command.chord !== undefined && command.heard === undefined;

export function ShortcutKeys(): null {
  const commands = useCommands();
  const run = useRunCommand();
  useEffect(() => {
    const keyed = commands.filter(heardHere);
    function onKeyDown(event: KeyboardEvent) {
      if (!singleKeyAllowed(event)) return;
      const command = keyed.find((candidate) => matchesChord(event, candidate.chord));
      if (!command) return;
      event.preventDefault();
      run(command.run);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commands, run]);
  return null;
}
