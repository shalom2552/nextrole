import { type ChangeSummary, copy, moveLabel, type Written } from "@nextrole/shared";
import { type QueryClient, type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useRef } from "react";
import { type ExternalToast, toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBulkBarShown, useSheetOpen } from "@/components/open-sheets";
import { Toaster } from "@/components/ui/sonner";
import { ApiError, apiRequest, failureMessage } from "../api/client";
import { documentTheme } from "../theme";

type UndoTarget = { kind: "change"; id: string } | { kind: "latest" };

function undoPath(target: UndoTarget): string {
  return target.kind === "latest" ? "/api/changes/undo-latest" : `/api/changes/${target.id}/undo`;
}

type Moved = { undone: ChangeSummary } | { redone: ChangeSummary };

const undoToastDuration = 6500;
const toastDuration = 2800;

// A change that offers Undo took something away (a delete), which a success check would cheer, so it shows no icon.
function showToast(label: string, { lost = false, ...data }: ExternalToast & { lost?: boolean } = {}) {
  toast.dismiss();
  placeOnMainPanel();
  const title = <ToastLabel label={label} />;
  if (lost) toast.message(title, data);
  else toast.success(title, data);
}

// Text the user gave sits in curly quotes. On a phone a long one is cut short on its own line (`index.css`), so the
// words after it, which say what happened, still fit the toast's two lines. One that ends the label (a value just set)
// has no words after it, so it runs on after the words before it and the toast's clamp cuts its end. A screen reader
// reads the whole label once.
function ToastLabel({ label }: { label: string }) {
  if (!label.includes("“")) return label;
  const parts = label.split(/(“[^”]*”)/);
  return (
    <>
      <span className="sr-only">{label}</span>
      <span aria-hidden>
        {parts.map((part, index) => {
          const end = /^\.?$/.test(parts[index + 1] ?? "");
          return index % 2 === 1 ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string, never reordered.
            <span key={index} className={end ? undefined : "whitespace-nowrap"}>
              “
              <span data-slot="toast-name" data-end={end || undefined}>
                {part.slice(1, -1)}
              </span>
              ”
            </span>
          ) : (
            part
          );
        })}
      </span>
    </>
  );
}

// A failed write with no field to show it at: `failed` ("Couldn’t …"), then why (`failureMessage`).
export function showErrorToast(error: unknown, failed: string) {
  placeOnMainPanel();
  toast.error(failureMessage(error, failed));
}

// A toast centers on the main panel, under the page it speaks of, not on the window, which the sidebar shares. The
// toaster sits outside the shell, so the panel's place is handed to it as it shows (`index.css`). A list's bulk action
// bar centers on the same place.
// Set only when changed: a root variable change restyles every element, which took seconds on a long list.
export function placeOnMainPanel() {
  const main = document.querySelector("[data-slot=sidebar-inset]")?.getBoundingClientRect();
  if (!main) return;
  const root = document.documentElement.style;
  const place = (name: string, value: string) => root.getPropertyValue(name) !== value && root.setProperty(name, value);
  place("--toast-center", `${main.left + main.width / 2}px`);
  place("--toast-room", `${main.width}px`);
}

// An undo or redo answers with no data, and may have rewritten anything in the cache. So nothing may keep showing
// what it had: a query on screen whose refetch fails loads afresh (and shows its failure), and one off screen is
// dropped to load when shown. Else a save built on that data would write back what the undo took away.
async function refetchAfterMove(queryClient: QueryClient) {
  const movedAt = Date.now();
  moving.set(queryClient, (moving.get(queryClient) ?? 0) + 1);
  try {
    await queryClient.invalidateQueries();
  } finally {
    moving.set(queryClient, (moving.get(queryClient) ?? 1) - 1);
  }
  queryClient.removeQueries({ type: "inactive" });
  await resetFailedSince(queryClient, movedAt);
}

// How many undo or redo refetches are out.
const moving = new WeakMap<QueryClient, number>();

const resetFailedSince = (queryClient: QueryClient, since: number) =>
  queryClient.resetQueries({ predicate: ({ state }) => state.status === "error" && state.errorUpdatedAt >= since });

// A write cancels the reads in flight under `refetch` before its answer goes in, an undo's refetch too, which puts back
// what the undo took away. So after a write that did, its own refetch stands in for the undo's: a query on screen whose
// refetch fails loads afresh.
async function refetchAfterWrite(queryClient: QueryClient, refetch: Refetch, overMove: boolean) {
  const refetchedAt = Date.now();
  await (refetch === "all" ? queryClient.invalidateQueries() : Promise.all(refetch.map((queryKey) => queryClient.invalidateQueries({ queryKey }))));
  if (overMove) await resetFailedSince(queryClient, refetchedAt);
}

function useUndo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: UndoTarget | { kind: "redo" }) =>
      apiRequest<Moved>(target.kind === "redo" ? "/api/changes/redo-latest" : undoPath(target), { method: "POST" }),
    onSuccess: async (moved) => {
      showToast("undone" in moved ? moveLabel.undone(moved.undone.label) : moveLabel.redone(moved.redone.label));
      await refetchAfterMove(queryClient);
    },
    // The api's refusal of an undo is a whole toast already ("Can’t undo: <label>. <reason>", "Nothing to undo.").
    onError: (error, target) => {
      if (!(error instanceof ApiError && error.status >= 400 && error.status < 500)) {
        return showErrorToast(error, target.kind === "redo" ? copy.app.undo.redoError : copy.app.undo.error);
      }
      placeOnMainPanel();
      toast.error(error.message);
    },
  });
}

type Refetch = readonly QueryKey[] | "all";

interface UndoableMutationOptions<Data, Variables> {
  mutationFn: (variables: Variables) => Promise<Written<Data>>;
  // Puts the write's answer in the queries that hold what it wrote, before `refetch` runs. A refetch that fails keeps
  // what a query had, so without this the screen would show the value from before the save, and the next save built on
  // the cache would send that back.
  cache: (queryClient: QueryClient, data: Data, variables: Variables) => void;
  // What the write may have changed beyond its answer (prefixes of query keys), refetched once the answer is in. The
  // refetch also replaces an answer that arrived after an undo of it. Covers every key `cache` writes, as reads under
  // it are cancelled before the answer goes in.
  refetch: Refetch | ((variables: Variables) => Refetch);
  // Runs between the two.
  onSuccess?: (data: Data) => unknown;
  undoable?: boolean | ((variables: Variables) => boolean);
  // Names the change in the toast; null shows no toast, undefined keeps the api's label. A value edited in place shows
  // itself, so its write passes null; Undo's toast still names it from the api's label.
  toastLabel?: (variables: Variables, data: Data) => string | null | undefined;
  // Toasts a failure, led by these words ("Couldn’t …"). For writes sent with no one waiting on the answer (the sheet
  // or row that sent it may be gone by then); a caller that awaits the write shows its failure itself.
  errorToast?: string | ((variables: Variables) => string);
}

export function useUndoableMutation<Data, Variables>({
  mutationFn,
  cache,
  refetch,
  onSuccess,
  undoable = false,
  toastLabel,
  errorToast,
}: UndoableMutationOptions<Data, Variables>) {
  const undo = useUndo();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn,
    onSuccess: async ({ data, change }, variables) => {
      const overMove = (moving.get(queryClient) ?? 0) > 0;
      const keys = typeof refetch === "function" ? refetch(variables) : refetch;
      // A read sent before the write and answered after it would put back what the answer replaced.
      await (keys === "all" ? queryClient.cancelQueries() : Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey }))));
      cache(queryClient, data, variables);
      const named = toastLabel?.(variables, data);
      if (change && named !== null) {
        const offersUndo = typeof undoable === "function" ? undoable(variables) : undoable;
        showToast(
          named ?? change.label,
          offersUndo
            ? {
                lost: true,
                action: (
                  <Button
                    variant="outline"
                    size="sm"
                    className="ms-buttons shrink-0"
                    onClick={() => {
                      toast.dismiss();
                      undo.mutate({ kind: "change", id: change.id });
                    }}
                  >
                    {copy.app.undo.button}
                  </Button>
                ),
                duration: undoToastDuration,
              }
            : undefined,
        );
      }
      await onSuccess?.(data);
      // Not awaited: with the answer in, the write is done, and leaving (which waits for saves) or the next save need
      // not wait for the refetch and its retries.
      void refetchAfterWrite(queryClient, keys, overMove);
    },
    onError:
      errorToast === undefined
        ? undefined
        : (error, variables) => showErrorToast(error, typeof errorToast === "function" ? errorToast(variables) : errorToast),
  });

  // A call with the same variables as one still out joins it instead of writing again: a double click or double tap
  // on Save lands before the button turns disabled, and would make two records.
  const running = useRef(new Map<string, Promise<Written<Data>>>());
  const { mutateAsync: send } = mutation;
  const mutateAsync = useCallback<typeof send>(
    (...args) => {
      const key = JSON.stringify(args[0]) ?? "";
      const joined = running.current.get(key);
      if (joined) return joined;
      const sent = send(...args).finally(() => running.current.delete(key));
      running.current.set(key, sent);
      return sent;
    },
    [send],
  );
  const mutate = useCallback<typeof mutation.mutate>((...args) => void mutateAsync(...args).catch(() => {}), [mutateAsync]);
  return { ...mutation, mutate, mutateAsync };
}

const nonTextInputs = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"]);

// Text fields keep Ctrl+Z and Ctrl+Shift+Z for their own typing undo and redo.
export function isTextEntry(target: EventTarget | null): boolean {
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

const toastOffset = { bottom: "var(--spacing-toast-offset)", top: "var(--spacing-toast-top)" };
const toastOverBarOffset = { ...toastOffset, bottom: "var(--spacing-toast-over-bar)" };

export function UndoProvider({ children }: { children: ReactNode }) {
  // Only phones open sheets, and a sheet covers the bottom, so its toasts go to the top (above the sheet's top margin).
  const sheetOpen = useSheetOpen();
  const offset = useBulkBarShown() ? toastOverBarOffset : toastOffset;
  return (
    <>
      {children}
      <UndoShortcut />
      <Toaster
        theme={documentTheme()}
        position={sheetOpen ? "top-center" : "bottom-center"}
        offset={offset}
        mobileOffset={offset}
        visibleToasts={1}
        duration={toastDuration}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "pointer-events-auto flex items-center gap-icon-label rounded-menu bg-popover px-toast-x py-toast-y font-sans text-toast text-popover-foreground shadow-lg",
            icon: "flex shrink-0",
            content: "min-w-0",
            title: "line-clamp-2",
          },
        }}
      />
    </>
  );
}
