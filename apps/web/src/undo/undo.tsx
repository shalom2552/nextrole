import type { ChangeSummary, Written } from "@jobtracker/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { apiRequest } from "../api/client";
import { documentTheme } from "../theme";

type UndoTarget = { kind: "change"; id: string } | { kind: "latest" };

function undoPath(target: UndoTarget): string {
  return target.kind === "latest" ? "/api/changes/undo-latest" : `/api/changes/${target.id}/undo`;
}

function useUndo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: UndoTarget) => apiRequest<{ undone: ChangeSummary }>(undoPath(target), { method: "POST" }),
    onSuccess: ({ undone }) => {
      toast.success(`Undone: ${undone.label}`);
      return queryClient.invalidateQueries();
    },
    onError: (error) => toast.error(error.message),
  });
}

interface UndoableMutationOptions<Data, Variables> {
  mutationFn: (variables: Variables) => Promise<Written<Data>>;
  onSuccess?: (data: Data) => unknown;
}

export function useUndoableMutation<Data, Variables>({ mutationFn, onSuccess }: UndoableMutationOptions<Data, Variables>) {
  const undo = useUndo();
  return useMutation({
    mutationFn,
    onSuccess: ({ data, change }) => {
      if (change) {
        toast(change.label, { action: { label: "Undo", onClick: () => undo.mutate({ kind: "change", id: change.id }) } });
      }
      return onSuccess?.(data);
    },
  });
}

const nonTextInputs = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"]);

// Text fields keep Ctrl+Z for their own typing undo.
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !nonTextInputs.has(target.type);
}

function UndoShortcut() {
  const { mutate } = useUndo();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isUndo = event.key.toLowerCase() === "z" && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;
      if (!isUndo || event.repeat || isTextEntry(event.target)) return;
      event.preventDefault();
      mutate({ kind: "latest" });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mutate]);

  return null;
}

export function UndoProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <UndoShortcut />
      <Toaster theme={documentTheme()} />
    </>
  );
}
