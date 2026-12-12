import { type ChangeSummary, changeToast, copy, moveLabel, type Said, type Written } from "@nextrole/shared";
import { type MutationKey, type QueryClient, type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type ExternalToast, toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBottomBarShown } from "@/components/open-sheets";
import { Toaster } from "@/components/ui/sonner";
import { focusLostOrOnToast, focusPastToast } from "@/lib/focus-lost";
import { isTextEntry } from "@/lib/key-target";
import { SharedValue, useSharedValue } from "@/lib/shared-value";
import { apiRequest, failureMessage, isRefusal } from "../api/client";
import { isGone } from "../api/query-client";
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

interface Created {
  id: string;
  queryKey: QueryKey;
}

interface CreatedRecords {
  by: Map<string, Created>;
  undone: SharedValue<ReadonlySet<string>>;
}

const createdRecords = new WeakMap<QueryClient, CreatedRecords>();

function createdOf(queryClient: QueryClient): CreatedRecords {
  const known = createdRecords.get(queryClient);
  if (known) return known;
  const fresh = { by: new Map(), undone: new SharedValue<ReadonlySet<string>>(new Set()) };
  createdRecords.set(queryClient, fresh);
  return fresh;
}

export function useUndoneCreates(): ReadonlySet<string> {
  return useSharedValue(createdOf(useQueryClient()).undone);
}

function noteCreateMoved(queryClient: QueryClient, moved: Moved) {
  const change = "undone" in moved ? moved.undone : "redone" in moved ? moved.redone : null;
  const records = createdOf(queryClient);
  const created = change && records.by.get(change.id);
  if (!created) return;
  const undone = new Set(records.undone.get());
  if ("undone" in moved) {
    undone.add(created.id);
    queryClient.removeQueries({ queryKey: created.queryKey, exact: true });
  } else undone.delete(created.id);
  records.undone.set(undone);
}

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

const lineCount = (text: HTMLElement) => new Set(Array.from(text.getClientRects(), (rect) => Math.round(rect.bottom))).size;

function cutFirstName(text: HTMLElement, lines: number) {
  const name = text.querySelector("[data-slot=toast-name]")?.firstChild;
  if (!(name instanceof Text) || lineCount(text) <= lines) return;
  const full = name.data;
  const show = (length: number) => {
    name.data = `${full.slice(0, length).trimEnd()}…`;
  };
  let low = 1;
  let high = full.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    show(mid);
    if (lineCount(text) <= lines) low = mid;
    else high = mid - 1;
  }
  show(low);
}

function ToastLabel({ label, line = false }: { label: string; line?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  const parts = label.split(/(“[^”]*”)/);
  const quoted = parts.length > 1;
  useLayoutEffect(() => {
    const shown = text.current;
    if (!shown) return;
    if (quoted) cutFirstName(shown, line ? 1 : 2);
    if (!line) fitToLines(shown);
  }, [line, quoted]);
  if (!quoted)
    return (
      <span ref={text} className={line ? "block truncate" : undefined}>
        {label}
      </span>
    );
  return (
    <>
      <span className="sr-only">{label}</span>
      <span ref={text} aria-hidden data-slot="toast-label" className="[overflow-wrap:anywhere]">
        {parts.map((part, index) =>
          index % 2 === 0 ? (
            part
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string, never reordered.
            <span key={index} data-slot="toast-quote">
              “<span data-slot="toast-name">{part.slice(1, -1)}</span>”
            </span>
          ),
        )}
      </span>
    </>
  );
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

const spoken = new Map<string, string>();

const resetFailedSince = (queryClient: QueryClient, since: number) =>
  queryClient.resetQueries({ predicate: ({ state }) => state.status === "error" && state.errorUpdatedAt >= since && !isGone(state.error) });

async function refetchAfterWrite(queryClient: QueryClient, refetch: Refetch, overMove: boolean) {
  const refetchedAt = Date.now();
  await (refetch === "all" ? queryClient.invalidateQueries() : Promise.all(refetch.map((queryKey) => queryClient.invalidateQueries({ queryKey }))));
  if (overMove) await resetFailedSince(queryClient, refetchedAt);
}

type Move = UndoTarget | { kind: "redo" };

function useUndo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: Move & { refocus?: Element | null; said?: string }) => apiRequest<Moved>(target.kind === "redo" ? "/api/changes/redo-latest" : undoPath(target), { method: "POST" }),
    onSuccess: async (moved, { refocus, said }) => {
      if ("nothing" in moved) {
        showToast(moved.nothing, { plain: true });
        return;
      }
      const change = "undone" in moved ? moved.undone : moved.redone;
      const words = said ?? spoken.get(change.id);
      showToast("undone" in moved ? moveLabel.undone(words) : moveLabel.redone(words), { plain: true });
      noteCreateMoved(queryClient, moved);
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
  creates?: (data: Data) => Created;
  waitsForRefetch?: boolean;
  said: Said | ((variables: Variables, data: Data) => Said);
  errorToast?: string | ((variables: Variables) => string);
  offer?: (answer: Written<Data>) => ToastOffer | undefined;
}

export function useUndoableMutation<Data, Variables>({
  mutationKey,
  mutationFn,
  cache,
  refetch,
  onSuccess,
  creates,
  waitsForRefetch = false,
  said,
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
      const told = typeof said === "function" ? said(variables, data) : said;
      cache(queryClient, data, variables);
      const offer = offers?.(answer);
      const words = changeToast(told);
      const pressed = document.activeElement;
      if (change) forgetToastUndo();
      if (change && creates) createdOf(queryClient).by.set(change.id, creates(data));
      if (change && words !== null) spoken.set(change.id, words);
      if (change && words !== null) {
        const onUndo = () => undo.mutate({ kind: "change", id: change.id, refocus: pressed, said: words });
        showUndoToast(words, onUndo, {
          note: offer?.note ?? ("note" in told ? told.note : undefined),
          other: offer && { label: offer.action, onPress: () => void offer.onAction().then(() => refocusIfLost(pressed)) },
        });
      }
      await onSuccess?.(data);
      const refetched = refetchAfterWrite(queryClient, keys, overMove);
      if (waitsForRefetch) await refetched;
    },
    onError: errorToast === undefined ? undefined : (error, variables) => showErrorToast(error, typeof errorToast === "function" ? errorToast(variables) : errorToast),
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

const toastOffset = { bottom: "var(--spacing-toast-offset)" };
const toastOverBarOffset = { ...toastOffset, bottom: "var(--spacing-toast-over-bar)" };

export function UndoProvider({ children }: { children: ReactNode }) {
  const offset = useBottomBarShown() ? toastOverBarOffset : toastOffset;
  return (
    <>
      {children}
      <UndoShortcut />
      <Toaster
        position="bottom-center"
        containerAriaLabel={copy.app.undo.region}
        offset={offset}
        mobileOffset={{ ...offset, left: "0", right: "0" }}
        visibleToasts={1}
        duration={toastDuration}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: "pointer-events-auto flex items-center gap-icon-label rounded-menu bg-popover px-toast-x py-toast-y font-sans text-toast text-popover-foreground shadow-lg",
            icon: "flex shrink-0",
            content: "min-w-0",
            title: "line-clamp-2",
          },
        }}
      />
    </>
  );
}
