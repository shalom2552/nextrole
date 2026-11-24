import { type ChangeSummary, copy, moveLabel, type Written } from "@nextrole/shared";
import { type QueryClient, type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef } from "react";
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

let toastUndo: { id: string | number; run: () => void } | null = null;

function forgetToastUndo() {
  toastUndo = null;
}

export function showToast(label: string, { lost = false, note, ...data }: ExternalToast & { lost?: boolean; note?: string } = {}) {
  forgetToastUndo();
  toast.dismiss();
  placeOnMainPanel();
  const title = note ? <ToastLines label={label} note={note} /> : <ToastLabel label={label} />;
  return lost ? toast.message(title, data) : toast.success(title, data);
}

function fitToLines(text: HTMLElement | null) {
  const box = text?.closest<HTMLElement>("[data-title]");
  if (!text || !box) return;
  const lines = Array.from(text.getClientRects());
  if (lines.length < 2) return;
  box.style.width = `${Math.ceil(Math.max(...lines.map((line) => line.right)) - box.getBoundingClientRect().left)}px`;
}

function ToastLines({ label, note }: { label: string; note: string }) {
  return (
    <>
      <span className="block truncate">
        <ToastLabel label={label} fit={false} />
      </span>
      <span className="block">{note}</span>
    </>
  );
}

function ToastLabel({ label, fit = true }: { label: string; fit?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (fit) fitToLines(text.current);
  }, [fit]);
  if (!label.includes("“")) return <span ref={text}>{label}</span>;
  const parts = label.split(/(“[^”]*”)/);
  return (
    <>
      <span className="sr-only">{label}</span>
      <span ref={text} aria-hidden>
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

export function showErrorToast(error: unknown, failed: string) {
  showMessageToast(failureMessage(error, failed));
}

export function showMessageToast(message: string) {
  placeOnMainPanel();
  toast.error(<ToastLabel label={message} />);
}

export function placeOnMainPanel() {
  const main = document.querySelector("[data-slot=sidebar-inset]")?.getBoundingClientRect();
  if (!main) return;
  const root = document.documentElement.style;
  const place = (name: string, value: string) => root.getPropertyValue(name) !== value && root.setProperty(name, value);
  place("--toast-center", `${main.left + main.width / 2}px`);
  place("--toast-room", `${main.width}px`);
}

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

const moving = new WeakMap<QueryClient, number>();

const resetFailedSince = (queryClient: QueryClient, since: number) =>
  queryClient.resetQueries({ predicate: ({ state }) => state.status === "error" && state.errorUpdatedAt >= since });

async function refetchAfterWrite(queryClient: QueryClient, refetch: Refetch, overMove: boolean) {
  const refetchedAt = Date.now();
  await (refetch === "all" ? queryClient.invalidateQueries() : Promise.all(refetch.map((queryKey) => queryClient.invalidateQueries({ queryKey }))));
  if (overMove) await resetFailedSince(queryClient, refetchedAt);
}

type Move = UndoTarget | { kind: "redo" };

function useUndo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: Move & { refocus?: Element | null }) =>
      apiRequest<Moved>(target.kind === "redo" ? "/api/changes/redo-latest" : undoPath(target), { method: "POST" }),
    onSuccess: async (moved, { refocus }) => {
      showToast("undone" in moved ? moveLabel.undone(moved.undone.label) : moveLabel.redone(moved.redone.label));
      await refetchAfterMove(queryClient);
      refocusIfLost(refocus);
    },
    onError: (error, target) => {
      if (!(error instanceof ApiError && error.status >= 400 && error.status < 500)) {
        return showErrorToast(error, target.kind === "redo" ? copy.app.undo.redoError : copy.app.undo.error);
      }
      showMessageToast(error.message);
    },
  });
}

export function refocusIfLost(refocus: Element | null | undefined) {
  const active = document.activeElement;
  const lost = active === null || active === document.body || active.closest("[data-sonner-toaster]") !== null;
  if (lost && refocus instanceof HTMLElement && refocus.isConnected) refocus.focus();
}

function ToastButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="ms-buttons shrink-0"
      onClick={() => {
        toast.dismiss();
        onPress();
      }}
    >
      {label}
    </Button>
  );
}

function ToastButtons({ children }: { children: ReactNode }) {
  return (
    <span data-slot="toast-buttons" className="ms-auto flex shrink-0">
      {children}
    </span>
  );
}

interface UndoToastExtras {
  note?: string;
  other?: { label: string; onPress: () => void };
  outsideJournal?: boolean;
}

export function showUndoToast(label: string, onUndo: () => void, { note, other, outsideJournal = false }: UndoToastExtras = {}) {
  const forget = () => {
    if (toastUndo?.run === undo) forgetToastUndo();
  };
  const undo = () => {
    forget();
    onUndo();
  };
  const id = showToast(label, {
    lost: true,
    note,
    action: (
      <ToastButtons>
        {other && <ToastButton label={other.label} onPress={other.onPress} />}
        <ToastButton label={copy.app.undo.button} onPress={undo} />
      </ToastButtons>
    ),
    duration: undoToastDuration,
    onDismiss: forget,
    onAutoClose: forget,
  });
  if (outsideJournal) toastUndo = { id, run: undo };
}

function runToastUndo(): boolean {
  const undo = toastUndo;
  if (!undo || !toast.getToasts().some((shown) => shown.id === undo.id)) return false;
  toast.dismiss();
  undo.run();
  return true;
}

export interface ToastOffer {
  note: string;
  action: string;
  onAction: () => Promise<unknown>;
}

type Refetch = readonly QueryKey[] | "all";

interface UndoableMutationOptions<Data, Variables> {
  mutationFn: (variables: Variables) => Promise<Written<Data>>;
  cache: (queryClient: QueryClient, data: Data, variables: Variables) => void;
  refetch: Refetch | ((variables: Variables) => Refetch);
  onSuccess?: (data: Data) => unknown;
  undoable?: boolean | ((variables: Variables) => boolean);
  toastLabel?: (variables: Variables, data: Data) => string | null | undefined;
  errorToast?: string | ((variables: Variables) => string);
  offer?: (answer: Written<Data>) => ToastOffer | undefined;
}

export function useUndoableMutation<Data, Variables>({
  mutationFn,
  cache,
  refetch,
  onSuccess,
  undoable = false,
  toastLabel,
  errorToast,
  offer: offers,
}: UndoableMutationOptions<Data, Variables>) {
  const undo = useUndo();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn,
    onSuccess: async (answer, variables) => {
      const { data, change } = answer;
      const overMove = (moving.get(queryClient) ?? 0) > 0;
      const keys = typeof refetch === "function" ? refetch(variables) : refetch;
      await (keys === "all" ? queryClient.cancelQueries() : Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey }))));
      cache(queryClient, data, variables);
      const offer = offers?.(answer);
      const named = toastLabel?.(variables, data);
      const pressed = document.activeElement;
      if (change) forgetToastUndo();
      if (change && named !== null) {
        const offersUndo = offer !== undefined || (typeof undoable === "function" ? undoable(variables) : undoable);
        if (offersUndo) {
          showUndoToast(named ?? change.label, () => undo.mutate({ kind: "change", id: change.id, refocus: pressed }), {
            note: offer?.note,
            other: offer && { label: offer.action, onPress: () => void offer.onAction().then(() => refocusIfLost(pressed)) },
          });
        } else showToast(named ?? change.label);
      }
      await onSuccess?.(data);
      void refetchAfterWrite(queryClient, keys, overMove);
    },
    onError:
      errorToast === undefined
        ? undefined
        : (error, variables) => showErrorToast(error, typeof errorToast === "function" ? errorToast(variables) : errorToast),
  });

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
      if (!event.shiftKey && runToastUndo()) return;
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
        mobileOffset={{ ...offset, left: "0", right: "0" }}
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
