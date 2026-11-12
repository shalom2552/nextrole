import type { ChangeSummary, Written } from "@jobtracker/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect } from "react";
import { type ExternalToast, toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { apiRequest } from "../api/client";
import { documentTheme } from "../theme";

type UndoTarget = { kind: "change"; id: string } | { kind: "latest" };

function undoPath(target: UndoTarget): string {
  return target.kind === "latest" ? "/api/changes/undo-latest" : `/api/changes/${target.id}/undo`;
}

type Moved = { undone: ChangeSummary } | { redone: ChangeSummary };

const undoToastDuration = 6500;
const toastDuration = 2800;

// One toast at a time: a new one replaces the last rather than queuing behind it.
function showToast(label: string, data?: ExternalToast) {
  toast.dismiss();
  toast.success(label, data);
}

// Undo a change (the given one, or the latest), or redo the last one undone.
function useUndo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: UndoTarget | { kind: "redo" }) =>
      apiRequest<Moved>(target.kind === "redo" ? "/api/changes/redo-latest" : undoPath(target), { method: "POST" }),
    onSuccess: (moved) => {
      showToast("undone" in moved ? `Undone: ${moved.undone.label}` : `Redone: ${moved.redone.label}`);
      return queryClient.invalidateQueries();
    },
    onError: (error) => toast.error(error.message),
  });
}

interface UndoableMutationOptions<Data, Variables> {
  mutationFn: (variables: Variables) => Promise<Written<Data>>;
  onSuccess?: (data: Data) => unknown;
  // Whether the toast offers an Undo button. Ctrl+Z undoes the change either way.
  undoable?: boolean | ((variables: Variables) => boolean);
}

export function useUndoableMutation<Data, Variables>({
  mutationFn,
  onSuccess,
  undoable = false,
}: UndoableMutationOptions<Data, Variables>) {
  const undo = useUndo();
  return useMutation({
    mutationFn,
    onSuccess: ({ data, change }, variables) => {
      if (change) {
        const offersUndo = typeof undoable === "function" ? undoable(variables) : undoable;
        showToast(
          change.label,
          offersUndo
            ? {
                action: { label: "Undo", onClick: () => undo.mutate({ kind: "change", id: change.id }) },
                duration: undoToastDuration,
              }
            : undefined,
        );
      }
      return onSuccess?.(data);
    },
  });
}

const nonTextInputs = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"]);

// Text fields keep Ctrl+Z and Ctrl+Shift+Z for their own typing undo and redo.
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !nonTextInputs.has(target.type);
}

function UndoShortcut() {
  const { mutate } = useUndo();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isUndoKey = event.key.toLowerCase() === "z" && (event.ctrlKey || event.metaKey) && !event.altKey;
      if (!isUndoKey || event.repeat || isTextEntry(event.target)) return;
      event.preventDefault();
      mutate(event.shiftKey ? { kind: "redo" } : { kind: "latest" });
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
      <Toaster
        theme={documentTheme()}
        position="bottom-center"
        offset="var(--spacing-toast-offset)"
        mobileOffset="var(--spacing-toast-offset)"
        visibleToasts={1}
        duration={toastDuration}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "flex items-center gap-icon-label rounded-toast bg-popover px-toast-x py-toast-y font-sans text-toast text-popover-foreground shadow-lg",
            icon: "flex shrink-0",
            content: "min-w-0",
            actionButton:
              "ms-buttons shrink-0 rounded-toast-button bg-muted px-toast-button-x py-toast-button-y text-toast font-semibold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          },
        }}
      />
    </>
  );
}
