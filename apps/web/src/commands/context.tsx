import { createContext, type ReactNode, use } from "react";
import type { Command } from "./commands";

const Commands = createContext<readonly Command[] | null>(null);

export function CommandsProvider({ commands, children }: { commands: readonly Command[]; children: ReactNode }) {
  return <Commands value={commands}>{children}</Commands>;
}

export function useCommands(): readonly Command[] {
  const commands = use(Commands);
  if (!commands) throw new Error("useCommands needs a CommandsProvider");
  return commands;
}
