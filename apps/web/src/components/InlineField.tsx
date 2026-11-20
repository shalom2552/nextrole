import { copy } from "@nextrole/shared";
import { type FocusEvent, type KeyboardEvent, type ReactNode, useContext, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { errorMessage, isTransient } from "../api/client";
import { useReadAfterReconnect } from "../api/query-client";
import { ErrorText } from "./ErrorText";
import { isComposing } from "./LineInput";
import { InSettingRow } from "./SettingRow";
import { keepDraftCopy, releaseDraftCopy, takeDraftCopy } from "./draft-copy";
import { useUnsavedDraft } from "./UnsavedChangesGuard";

const changedSince = copy.common.components.inlineField.changedError;

export type InlineSaveOn = "commit" | "change";

interface InlineFieldControl<T> {
  id: string;
  value: T;
  invalid: boolean;
  describedBy: string | undefined;
  onChange: (value: T) => void;
  // With a value, the control's own explicit save of it (a date's Clear); without, the save blur makes.
  commit: (...value: [T] | []) => Promise<boolean>;
}

interface InlineFieldProps<T> {
  value: T;
  onSave: (value: T) => string | null | Promise<string | null>;
  saveOn?: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  // The client's own check of a value, run as the user edits one that shows an error, so the error goes as soon as
  // the value is fixed (or changes to the new reason), and on Enter, which then keeps the field. Without it, any edit
  // clears the error.
  check?: (value: T) => string | null;
  error?: string;
  id?: string;
  // Keeps the control's own box at rest, where a row of controls should read as controls. A setting row's are by default.
  boxed?: boolean;
  // Names the value for a copy kept while the page is hidden (`draft-copy.ts`), so a page closed before its save
  // landed has the typed value back. Only a saved value has one: a New page's draft asks before it is left instead.
  // `current` is true once `value` was read from the server since the field showed: a kept copy is compared with the
  // value only then, as a cached one may be older than the change the copy must not be saved over.
  copy?: { key: string; current: boolean };
  className?: string;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

// The value as typed, and the saved value it was typed over.
interface Draft<T> {
  value: T;
  base: T;
}

// One value edited in place. What each state does on each event, so a newer saved value is never written over and
// typed text never dropped without the user's own word (Enter, an edit, Escape, Discard):
// - Typing: Enter, blur, leaving and hiding the app save it; Escape reverts; closing the tab asks.
// - Invalid, or its save failed: it stays as typed with the reason. Enter and blur try again, Enter keeps the field when
//   the client's check refuses it; leaving tries, then asks. A save that got no answer (offline) goes again once the
//   app is back online and the value has been read afresh.
// - Typed over a value that has changed since (a copy kept from a closed page, or a refetch bringing another device's
//   or an undo's change under a draft): it shows unsaved with why. Blur, leaving and hiding send nothing (leaving asks,
//   Discard drops it); Enter, or editing it, saves it over the change; Escape takes the newer value.
// - A refetch that brings the very value typed settles it.
export function InlineField<T>({
  value,
  onSave,
  saveOn = "commit",
  equals = Object.is,
  check,
  error: outsideError,
  id,
  boxed: boxedHere,
  copy,
  className,
  children,
}: InlineFieldProps<T>) {
  const inSettingRow = useContext(InSettingRow);
  const boxed = boxedHere ?? inSettingRow;
  const copyKey = copy?.key;
  const ownId = useId();
  const controlId = id ?? ownId;
  const errorId = `${controlId}-error`;
  const [draft, setDraftState] = useState<Draft<T> | null>(null);
  // The field's own verdict on the shown value; null leaves it to the `error` from outside (a page's check on Save),
  // until the user edits the value or a new outside error arrives.
  const [own, setOwn] = useState<{ error: string | null } | null>(null);
  const [seenOutside, setSeenOutside] = useState(outsideError);
  if (outsideError !== seenOutside) {
    setSeenOutside(outsideError);
    setOwn(null);
  }
  const setError = (next: string | null) => setOwn({ error: next });
  // The draft as last typed, the value being saved and the one newer value waiting behind it. Handlers read them before a render catches up.
  const latest = useRef<Draft<T> | null>(null);
  const saving = useRef<{ value: T } | null>(null);
  const queued = useRef<{ value: T } | null>(null);
  const sent = useRef<Promise<boolean>>(Promise.resolve(true));
  const savedValue = useRef(value);
  savedValue.current = value;
  // Set while the last save of the draft got no answer, so it goes again once the app is back online.
  const unanswered = useRef(false);
  // Set once a copy kept by a closed page is dealt with: weighed when the record was read, or dropped by an edit before.
  const restored = useRef(false);

  // The saved value moved under the draft while no save of it was out: the change is someone else's, not this save's
  // answer. Every change of `saving` comes with a state update, so a render reads it as current.
  const overNewer = () => latest.current !== null && saving.current === null && !equals(latest.current.base, savedValue.current);
  const conflicted = draft !== null && saving.current === null && !equals(draft.base, value);
  const error = conflicted ? changedSince : own ? own.error : (outsideError ?? null);

  function setDraft(next: Draft<T> | null) {
    latest.current = next;
    setDraftState(next);
    if (next) return;
    unanswered.current = false;
    if (copyKey) releaseDraftCopy(copyKey);
  }

  // The user's own word on the draft: it is typed over the value saved now, whatever changed since. Given before the
  // record came back, it is their latest word over a copy kept by a closed page too, which goes unseen.
  function adopt(next: T) {
    if (!restored.current) {
      restored.current = true;
      if (copyKey) takeDraftCopy(copyKey);
    }
    setDraft({ value: next, base: savedValue.current });
  }

  // One save at a time: a change made while one is out waits and goes after it, so the last thing the user chose is what ends up saved.
  function save(next: T): Promise<boolean> {
    if (saving.current) {
      queued.current = equals(saving.current.value, next) ? null : { value: next };
      return sent.current;
    }
    if (equals(next, value)) {
      setDraft(null);
      setOwn(null);
      return Promise.resolve(true);
    }
    sent.current = send(next);
    return sent.current;
  }

  // True once the value is saved. A refused or failed save keeps it as the draft, with the reason at the field.
  async function send(next: T): Promise<boolean> {
    saving.current = { value: next };
    let failure: string | null;
    let transient = false;
    try {
      failure = await onSave(next);
    } catch (thrown) {
      failure = errorMessage(thrown);
      transient = isTransient(thrown);
    }
    saving.current = null;
    unanswered.current = transient;
    const following = queued.current;
    queued.current = null;
    if (following) {
      // After a failure the saved value did not move, so a waiting change back to it has nothing left to save.
      if (!failure || !equals(following.value, savedValue.current)) {
        return send(following.value);
      }
      setDraft(null);
      setError(null);
      return true;
    }
    setError(failure);
    if (!failure && latest.current) {
      // Typed on while it saved: what is left is typed over the value just saved.
      if (equals(latest.current.value, next)) setDraft(null);
      else setDraft({ value: latest.current.value, base: next });
    }
    return failure === null;
  }

  // A refetch that brings the very value the draft holds (a save that timed out but went through, or the same edit made
  // elsewhere) settles it, so its error goes and later changes from outside show again.
  const settle = useEffectEvent((next: T) => {
    if (!saving.current && latest.current && equals(latest.current.value, next)) {
      setDraft(null);
      setOwn(null);
    }
  });
  useEffect(() => settle(value), [value]);

  function commit(...given: [T] | []): Promise<boolean> {
    if (given.length === 1) adopt(given[0]);
    else if (overNewer()) return Promise.resolve(false);
    return latest.current ? save(latest.current.value) : Promise.resolve(true);
  }

  function onChange(next: T) {
    adopt(next);
    unanswered.current = false;
    if (error !== null) setError(check ? check(next) : null);
    if (saveOn === "change") void save(next);
  }

  // A choice saves as it is made; a typed value waits for Enter or blur, so it is what a page left too soon would lose.
  const unsaved = () => saveOn === "commit" && latest.current !== null && !equals(latest.current.value, savedValue.current);
  useUnsavedDraft({ unsaved, save: () => commit() });

  // The guard saves the value as the page hides; the copy covers a page closed before that save lands.
  const keepCopy = useEffectEvent(() => {
    if (copyKey && latest.current && unsaved()) keepDraftCopy(copyKey, latest.current);
  });
  // A copy left by a closed page: saved meanwhile, it goes; typed over the value still saved, its save goes again;
  // typed over a value changed since, it shows unsaved with why, for the user to save or Escape.
  const restoreCopy = useEffectEvent(() => {
    const kept = copyKey ? takeDraftCopy<T>(copyKey) : null;
    if (!kept || equals(kept.value, value)) return;
    setDraft(kept);
    if (equals(kept.base, value)) void save(kept.value);
  });
  const current = copy?.current ?? false;
  useEffect(() => {
    if (!current || restored.current) return;
    restored.current = true;
    restoreCopy();
  }, [current]);
  useEffect(() => {
    if (!copyKey) return;
    const key = copyKey;
    function onVisibility() {
      if (document.visibilityState === "hidden") keepCopy();
      else releaseDraftCopy(key);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [copyKey]);

  // The read after a reconnect has brought the value as the server holds it, so a draft that changed nowhere since is
  // safe to send again; one typed over a change shows that instead.
  const reconnects = useReadAfterReconnect();
  const resend = useEffectEvent(() => {
    if (unanswered.current && latest.current && !overNewer()) void save(latest.current.value);
  });
  useEffect(() => {
    if (reconnects > 0) resend();
  }, [reconnects]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (saveOn === "change" || isComposing(event)) return;
    if (event.key === "Escape" && latest.current) {
      setDraft(null);
      setOwn(null);
      return;
    }
    if (event.key !== "Enter" || !(event.target instanceof HTMLElement)) return;
    // In multi-line text Enter is a new line; Ctrl+Enter saves. A textarea that already prevented Enter (LineInput) is one line.
    const multiline = (event.target instanceof HTMLTextAreaElement && !event.defaultPrevented) || event.target.isContentEditable;
    if (multiline && !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (latest.current) {
      adopt(latest.current.value);
      // A value the client refuses keeps the field, with why, so it can be fixed at once.
      const refusal = check?.(latest.current.value) ?? null;
      if (refusal) return setError(refusal);
    }
    // Leaving the field drops a phone's keyboard. A date box brings none, and leaving it in a dialog dropped focus out
    // of the dialog, so it saves where it is.
    if (event.target instanceof HTMLInputElement && event.target.type.startsWith("date")) return void commit();
    event.target.blur();
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (saveOn === "change" || event.currentTarget.contains(event.relatedTarget)) return;
    void commit();
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears keys and focus bubbling up from the control inside.
    <div
      data-slot={boxed ? undefined : "inline-field"}
      // A draft that Escape reverts: a dialog around the field leaves that Escape to the field.
      data-editing={draft && saveOn === "commit" ? "" : undefined}
      className={cn("min-w-0", className)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      {children({
        id: controlId,
        value: draft ? draft.value : value,
        invalid: error !== null,
        describedBy: error ? errorId : undefined,
        onChange,
        commit,
      })}
      {error && (
        <ErrorText id={errorId} className="mt-label">{error}</ErrorText>
      )}
    </div>
  );
}
