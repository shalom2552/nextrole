import { type ChangeSummary, copy, moveLabel, type Written } from "@nextrole/shared";
import { type MutationKey, type QueryClient, type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type ExternalToast, toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBulkBarShown, useSheetOpen } from "@/components/open-sheets";
import { Toaster } from "@/components/ui/sonner";
import { focusLostOrOnToast, focusPastToast } from "@/lib/focus-lost";
import { isTextEntry } from "@/lib/key-target";
import { apiRequest, failureMessage, isRefusal } from "../api/client";
import { matchesChord } from "@/lib/chord";
import { ownChords } from "../commands/keys";

type UndoTarget = { kind: "change"; id: string } | { kind: "latest" };

function undoPath(target: UndoTarget): string {
  return target.kind === "latest" ? "/api/changes/undo-latest" : `/api/changes/${target.id}/undo`;
}

type Moved = { undone: ChangeSummary } | { redone: ChangeSummary } | { nothing: string };

const undoToastDuration = 6500;
const toastDuration = 2800;

let toastUndo: { id: string | number; run: () => void } | null = null;

function forgetToastUndo() {
  toastUndo = null;
}

export function showToast(label: string, { plain = false, note, ...data }: ExternalToast & { plain?: boolean; note?: string } = {}) {
  forgetToastUndo();
  toast.dismiss();
  const title = note ? <ToastLines first={label} second={note} /> : <ToastLabel label={label} />;
  return plain ? toast.message(title, data) : toast.success(title, data);
}

function fitToLines(text: HTMLElement | null) {
  const box = text?.closest<HTMLElement>("[data-title]");
  if (!text || !box) return;
  const lines = Array.from(text.getClientRects());
  if (lines.length < 2) return;
  box.style.width = `${Math.ceil(Math.max(...lines.map((line) => line.right)) - box.getBoundingClientRect().left)}px`;
}

function cutNames(text: HTMLElement | null) {
  for (const name of text?.querySelectorAll<HTMLElement>("[data-slot=toast-name]") ?? []) {
    const node = name.firstChild;
    const full = node?.nodeValue ?? "";
    const room = name.clientWidth;
    if (!node || name.scrollWidth <= room) continue;
    let low = 0;
    let high = full.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      node.nodeValue = `${full.slice(0, mid)}…`;
      if (name.scrollWidth <= room) low = mid;
      else high = mid - 1;
    }
    node.nodeValue = `${full.slice(0, low).trimEnd()}…`;
  }
}

function ToastLines({ first, second }: { first: string; second: string }) {
  return (
    <>
      <ToastLabel label={first} line />
      <span className="block text-caption text-muted-foreground">
        <ToastLabel label={second} line />
      </span>
    </>
  );
}

function ToastLabel({ label, line = false }: { label: string; line?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => cutNames(text.current));
  useLayoutEffect(() => {
    if (!line) fitToLines(text.current);
  }, [line]);
  const parts = label.split(/(“[^”]*”)/);
  if (parts.length === 1)
    return (
      <span ref={text} className={line ? "block truncate" : undefined}>
        {label}
      </span>
    );
  return (
    <>
      <span className="sr-only">{label}</span>
      <span ref={text} aria-hidden data-slot={line ? "toast-line" : "toast-label"}>
        {parts.map((part, index) => {
          if (index % 2 === 0) return index === 0 || endsLabel(part) ? part : null;
          const end = endsLabel(parts[index + 1]);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string, never reordered.
            <span key={index} data-slot="toast-quote" data-end={end || undefined} className={end ? undefined : "whitespace-pre"}>
              “<span data-slot="toast-name">{part.slice(1, -1)}</span>”{end ? null : parts[index + 1]}
            </span>
          );
        })}
      </span>
    </>
  );
}

function endsLabel(part: string | undefined) {
  return /^\.?$/.test(part ?? "");
}

export function showErrorToast(error: unknown, failed: string) {
  showMessageToast(failureMessage(error, failed));
}

export function showMessageToast(message: string) {
  toast.error(<ToastLabel label={message} />);
}

export async function refetchEverything(queryClient: QueryClient) {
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
      if ("nothing" in moved) {
        showToast(moved.nothing, { plain: true });
        return;
      }
      showToast("undone" in moved ? moveLabel.undone : moveLabel.redone, { plain: true, note: "undone" in moved ? moved.undone.label : moved.redone.label });
      await refetchEverything(queryClient);
      refocusIfLost(refocus);
    },
    onError: (error, target) => {
      if (!isRefusal(error)) {
        return showErrorToast(error, target.kind === "redo" ? copy.app.undo.redoError : copy.app.undo.error);
      }
      showMessageToast(error.message);
    },
  });
}

export function refocusIfLost(refocus: Element | null | undefined) {
  if (focusLostOrOnToast() && refocus instanceof HTMLElement && refocus.isConnected) focusPastToast(refocus);
}

function ToastButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="ms-buttons shrink-0"
      onClick={(event) => {
        event.currentTarget.blur();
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
    plain: true,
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
  mutationKey?: MutationKey;
  mutationFn: (variables: Variables) => Promise<Written<Data>>;
  cache: (queryClient: QueryClient, data: Data, variables: Variables) => void;
  refetch: Refetch | ((variables: Variables) => Refetch);
  onSuccess?: (data: Data) => unknown;
  undoable?: boolean | ((variables: Variables) => boolean);
  toastLabel?: (variables: Variables, data: Data) => string | null | undefined;
  toastNote?: (variables: Variables) => string | undefined;
  errorToast?: string | ((variables: Variables) => string);
  offer?: (answer: Written<Data>) => ToastOffer | undefined;
}

export function useUndoableMutation<Data, Variables>({
  mutationKey,
  mutationFn,
  cache,
  refetch,
  onSuccess,
  undoable = false,
  toastLabel,
  toastNote,
  errorToast,
  offer: offers,
}: UndoableMutationOptions<Data, Variables>) {
  const undo = useUndo();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationKey,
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
            note: offer?.note ?? toastNote?.(variables),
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

export function useUndoActions() {
  const { mutate } = useUndo();
  return useMemo(
    () => ({
      undo: () => {
        if (!runToastUndo()) mutate({ kind: "latest" });
      },
      redo: () => mutate({ kind: "redo" }),
    }),
    [mutate],
  );
}

function UndoShortcut() {
  const { undo, redo } = useUndoActions();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const redoKey = matchesChord(event, ownChords.redo);
      if (!(redoKey || matchesChord(event, ownChords.undo)) || event.repeat || isTextEntry(event.target)) return;
      event.preventDefault();
      if (redoKey) redo();
      else undo();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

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
