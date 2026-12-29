import { copy } from "@nextrole/shared";
import { type FocusEvent, type KeyboardEvent, type ReactNode, useContext, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { matchesChord } from "@/lib/chord";
import { leaveBox } from "@/lib/focus-lost";
import { cn } from "@/lib/utils";
import { errorMessage, isTransient } from "../api/client";
import { useReadAfterReconnect } from "../api/query-client";
import { ownChords } from "../commands/keys";
import { ErrorText } from "./ErrorText";
import { isComposing } from "./LineInput";
import { InSettingRow } from "./SettingRow";
import { keepDraftCopy, releaseDraftCopy, takeDraftCopy } from "./draft-copy";
import { useUnsavedDraft } from "./UnsavedChangesGuard";

const changedSince = copy.common.components.inlineField.changedError;

const fieldAction = "[data-field-action]";

const pressable = "button, a[href]";

const keepsFocusOnEnter = /^(date|time)/;

export type InlineSaveOn = "commit" | "change";

export interface InlineFieldControl<T> {
  id: string;
  value: T;
  saved: T;
  invalid: boolean;
  describedBy: string | undefined;
  onChange: (value: T) => void;
  commit: (...value: [T] | []) => Promise<boolean>;
}

export interface InlineDraft<T> {
  value: T;
  base: T;
}

export interface HeldDraft<T> {
  draft: InlineDraft<T> | undefined;
  hold: (draft: InlineDraft<T> | null) => void;
}

interface InlineFieldProps<T> {
  value: T;
  onSave: (value: T) => string | null | Promise<string | null>;
  saveOn?: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  check?: (value: T) => string | null;
  error?: string;
  id?: string;
  boxed?: boolean;
  copy?: { key: string; current: boolean };
  revertRefused?: boolean;
  keepsFocus?: boolean;
  onEnter?: () => void;
  onLeave?: (to: "next" | "prev" | "none") => void;
  held?: HeldDraft<T>;
  showError?: (error: ReactNode) => ReactNode;
  className?: string;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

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
  revertRefused = false,
  keepsFocus = false,
  onEnter,
  onLeave,
  held,
  showError,
  className,
  children,
}: InlineFieldProps<T>) {
  const inSettingRow = useContext(InSettingRow);
  const boxed = boxedHere ?? inSettingRow;
  const copyKey = copy?.key;
  const ownId = useId();
  const controlId = id ?? ownId;
  const errorId = `${controlId}-error`;
  const [draft, setDraftState] = useState<InlineDraft<T> | null>(held?.draft ?? null);
  const [own, setOwn] = useState<{ error: string | null } | null>(null);
  const [seenOutside, setSeenOutside] = useState(outsideError);
  if (outsideError !== seenOutside) {
    setSeenOutside(outsideError);
    setOwn(null);
  }
  const setError = (next: string | null) => setOwn({ error: next });
  const latest = useRef<InlineDraft<T> | null>(draft);
  const saving = useRef<{ value: T } | null>(null);
  const queued = useRef<{ value: T } | null>(null);
  const sent = useRef<Promise<boolean>>(Promise.resolve(true));
  const savedValue = useRef(value);
  savedValue.current = value;
  const unanswered = useRef(false);
  const restored = useRef(false);

  const overNewer = () => latest.current !== null && saving.current === null && !equals(latest.current.base, savedValue.current);
  const conflicted = draft !== null && saving.current === null && !equals(draft.base, value);
  const error = conflicted ? changedSince : own ? own.error : (outsideError ?? null);

  function setDraft(next: InlineDraft<T> | null) {
    latest.current = next;
    setDraftState(next);
    if (next) return;
    unanswered.current = false;
    if (copyKey) releaseDraftCopy(copyKey);
    held?.hold(null);
  }

  function adopt(next: T) {
    if (!restored.current) {
      restored.current = true;
      if (copyKey) takeDraftCopy(copyKey);
    }
    setDraft({ value: next, base: savedValue.current });
  }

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

  async function send(next: T): Promise<boolean> {
    saving.current = { value: next };
    let failure: string | null;
    let transient = false;
    let refused = false;
    try {
      failure = await onSave(next);
    } catch (thrown) {
      failure = errorMessage(thrown);
      transient = isTransient(thrown);
      refused = !transient;
    }
    saving.current = null;
    unanswered.current = transient;
    const following = queued.current;
    queued.current = null;
    if (following) {
      if (!failure || !equals(following.value, savedValue.current)) {
        return send(following.value);
      }
      setDraft(null);
      setError(null);
      return true;
    }
    setError(failure);
    if (refused && revertRefused) setDraft(null);
    if (!failure && latest.current) {
      if (equals(latest.current.value, next)) setDraft(null);
      else setDraft({ value: latest.current.value, base: next });
    }
    return failure === null;
  }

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

  const unsaved = () => saveOn === "commit" && latest.current !== null && !equals(latest.current.value, savedValue.current);
  useUnsavedDraft({ unsaved, save: () => commit() });

  const holdDraft = useEffectEvent(() => {
    if (unsaved()) held?.hold(latest.current);
  });
  useLayoutEffect(() => () => holdDraft(), []);

  const keepCopy = useEffectEvent(() => {
    if (copyKey && latest.current && unsaved()) keepDraftCopy(copyKey, latest.current);
  });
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

  const reconnects = useReadAfterReconnect();
  const resend = useEffectEvent(() => {
    if (unanswered.current && latest.current && !overNewer()) void save(latest.current.value);
  });
  useEffect(() => {
    if (reconnects > 0) resend();
  }, [reconnects]);

  function commitThen(done: () => void) {
    void commit().then((saved) => saved && latest.current === null && done());
  }

  function refused(): boolean {
    const refusal = latest.current ? (check?.(latest.current.value) ?? null) : null;
    if (refusal) setError(refusal);
    return refusal !== null;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (saveOn === "change" || isComposing(event)) return;
    if (matchesChord(event.nativeEvent, ownChords.cancelEdit) && latest.current) {
      setDraft(null);
      setOwn(null);
      return;
    }
    if (event.key === "Tab" && onLeave) {
      event.preventDefault();
      if (!refused()) commitThen(() => onLeave(event.shiftKey ? "prev" : "next"));
      return;
    }
    if (event.key !== "Enter" || !(event.target instanceof HTMLElement) || event.target.closest(pressable)) return;
    const multiline = (event.target instanceof HTMLTextAreaElement && !event.defaultPrevented) || event.target.isContentEditable;
    if (multiline && !matchesChord(event.nativeEvent, ownChords.saveText)) return;
    event.preventDefault();
    if (latest.current) adopt(latest.current.value);
    if (refused()) return;
    if (onEnter) return commitThen(onEnter);
    if (keepsFocus || (event.target instanceof HTMLInputElement && keepsFocusOnEnter.test(event.target.type))) return void commit();
    leaveBox(event.target);
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    const within = event.relatedTarget instanceof Element && event.currentTarget.contains(event.relatedTarget) && !event.relatedTarget.closest(fieldAction);
    if (saveOn === "change" || within) return;
    if (refused()) return;
    if (onLeave) commitThen(() => onLeave("none"));
    else void commit();
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears keys and focus bubbling up from the control inside.
    <div data-slot={boxed ? undefined : "inline-field"} data-editing={draft && saveOn === "commit" ? "" : undefined} className={cn("min-w-0", className)} onKeyDown={onKeyDown} onBlur={onBlur}>
      {children({
        id: controlId,
        value: draft ? draft.value : value,
        saved: value,
        invalid: error !== null,
        describedBy: error ? errorId : undefined,
        onChange,
        commit,
      })}
      {error &&
        (showError ? (
          showError(<ErrorText id={errorId}>{error}</ErrorText>)
        ) : (
          <ErrorText id={errorId} className="mt-label">
            {error}
          </ErrorText>
        ))}
    </div>
  );
}
