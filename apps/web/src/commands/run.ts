import { dayOf, entityTypes, type RecordRef } from "@nextrole/shared";
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { editOnArrival, editRequest } from "../dashboard/edit-mode";
import { recordPath } from "../entities/paths";
import { inboxRequest } from "../notifications/open";
import { useUpdateSettings } from "../settings/api";
import { documentTheme } from "../theme";
import { useUndoActions } from "../undo/undo";
import type { CommandContext, CommandRun } from "./commands";

function recordHere(router: AnyRouter): RecordRef | undefined {
  const { matches } = router.state;
  for (const type of entityTypes) {
    const id = matches.find((match) => match.routeId === recordPath(type, "$id"))?.params.id;
    if (typeof id === "string") return { type: type.slug, id };
  }
  return undefined;
}

function useCommandContext(router: AnyRouter): CommandContext {
  const { mutate: updateSettings } = useUpdateSettings();
  const { undo, redo } = useUndoActions();
  return useMemo(
    () => ({
      switchTheme: () => updateSettings({ theme: documentTheme() === "dark" ? "light" : "dark" }),
      setTheme: (theme) => updateSettings({ theme }),
      undo,
      redo,
      editDashboard: () => {
        if (!editRequest.ask()) void router.navigate({ to: "/", state: editOnArrival() });
      },
      openNotifications: () => void inboxRequest.ask(),
    }),
    [updateSettings, undo, redo, router],
  );
}

export function useRunCommand(): (run: CommandRun) => void {
  const router = useRouter();
  const context = useCommandContext(router);
  return useCallback(
    (run: CommandRun) => {
      if ("act" in run) return run.act(context);
      const at = recordHere(router);
      void router.navigate({ to: run.to, hash: run.hash, search: { ...run.search?.(dayOf(new Date())), ...(at && run.from?.(at)) } });
    },
    [router, context],
  );
}
