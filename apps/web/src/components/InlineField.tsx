import { type FocusEvent, type KeyboardEvent, type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { errorMessage } from "../api/client";
import { ErrorText } from "./ErrorText";
import { dropDraftCopy, keepDraftCopy, readDraftCopy } from "./draft-copy";
import { useUnsavedDraft } from "./UnsavedChangesGuard";

const changedSince = "Not saved: this changed since you typed it.";

export type InlineSaveOn = "commit" | "change";

interface InlineFieldControl<T> {
  id: string;
  value: T;
  invalid: boolean;
  describedBy: string | undefined;
  onChange: (value: T) => void;
  commit: (...value: [T] | []) => Promise<boolean>;
}

interface InlineFieldProps<T> {
  value: T;
  onSave: (value: T) => string | null | Promise<string | null>;
  saveOn?: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  // The client's own check of a value, run as the user edits one that shows an error, so the error goes as soon as
  // the value is fixed (or changes to the new reason). Without it, any edit clears the error.
  check?: (value: T) => string | null;
  error?: string;
  id?: string;
  // Keeps the control's own box at rest, where a row of controls should read as controls (Settings).
  boxed?: boolean;
  // Names the value for a copy kept while the page is hidden (`draft-copy.ts`), so a page closed before its save
  // landed has the typed value back. Only a saved value has one: a New page's draft asks before it is left instead.
  // `current` is true once `value` was read from the server since the field showed: a kept copy is compared with the
  // value only then, as a cached one may be older than the change the copy must not be saved over.
  copy?: { key: string; current: boolean };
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
  boxed = false,
  copy,
  className,
  children,
}: InlineFieldProps<T>) {
  const copyKey = copy?.key;
  const ownId = useId();
  const controlId = id ?? ownId;
  const errorId = `${controlId}-error`;
  const [draft, setDraftState] = useState<{ value: T } | null>(null);
  // The field's own verdict on the shown value; null leaves it to the `error` from outside (a page's check on Save),
  // until the user edits the value or a new outside error arrives.
  const [own, setOwn] = useState<{ error: string | null } | null>(null);
  const [seenOutside, setSeenOutside] = useState(outsideError);
  if (outsideError !== seenOutside) {
    setSeenOutside(outsideError);
    setOwn(null);
  }
  const error = own ? own.error : (outsideError ?? null);
  const setError = (next: string | null) => setOwn({ error: next });
  // The draft as last typed, the value being saved and the one newer value waiting behind it. Handlers read them before a render catches up.
  const latest = useRef<{ value: T } | null>(null);
  const saving = useRef<{ value: T } | null>(null);
  const queued = useRef<{ value: T } | null>(null);
  const sent = useRef<Promise<boolean>>(Promise.resolve(true));
  const savedValue = useRef(value);
  savedValue.current = value;
  // Set while the draft is a kept copy typed over a value that changed since: only the user may save it over that
  // change (Enter or blur), so leaving asks and hiding sends nothing. Holds the value it was typed over.
  const conflict = useRef<{ base: T } | null>(null);

  function setDraft(next: { value: T } | null) {
    latest.current = next;
    setDraftState(next);
    if (next) return;
    conflict.current = null;
    if (copyKey) dropDraftCopy(copyKey);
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
    try {
      failure = await onSave(next);
    } catch (thrown) {
      failure = errorMessage(thrown);
    }
    saving.current = null;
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
    if (!failure && latest.current && equals(latest.current.value, next)) setDraft(null);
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
    conflict.current = null;
    if (given.length === 1) setDraft({ value: given[0] });
    return latest.current ? save(latest.current.value) : Promise.resolve(true);
  }

  function onChange(next: T) {
    setDraft({ value: next });
    if (error !== null) setError(check ? check(next) : null);
    if (saveOn === "change") void save(next);
  }

  // A choice saves as it is made; a typed value waits for Enter or blur, so it is what a page left too soon would lose.
  const unsaved = () => saveOn === "commit" && latest.current !== null && !equals(latest.current.value, savedValue.current);
  useUnsavedDraft({ unsaved, save: () => (conflict.current ? Promise.resolve(false) : commit()) });

  // The guard saves the value as the page hides; the copy covers a page closed before that save lands. Leaving within
  // the app has saved or discarded the value by the time the field goes, so its copy goes with it.
  const keepCopy = useEffectEvent(() => {
    if (copyKey && latest.current && unsaved()) {
      keepDraftCopy(copyKey, { value: latest.current.value, base: conflict.current ? conflict.current.base : savedValue.current });
    }
  });
  // A copy left by a closed page: saved meanwhile, it goes; typed over the value still saved, its save goes again;
  // typed over a value changed since, it shows unsaved with why, for the user to save or Escape.
  const restoreCopy = useEffectEvent(() => {
    const kept = copyKey ? readDraftCopy<T>(copyKey) : null;
    if (!kept || !copyKey) return;
    if (equals(kept.value, value)) return dropDraftCopy(copyKey);
    setDraft({ value: kept.value });
    if (equals(kept.base, value)) return void save(kept.value);
    conflict.current = { base: kept.base };
    setError(changedSince);
  });
  const restored = useRef(false);
  const current = copy?.current ?? false;
  useEffect(() => {
    if (!current || restored.current) return;
    restored.current = true;
    // A value typed before the record came back is the user's latest word.
    if (!latest.current) restoreCopy();
  }, [current]);
  useEffect(() => {
    if (!copyKey) return;
    function onHide() {
      if (document.visibilityState === "hidden") keepCopy();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      dropDraftCopy(copyKey);
    };
  }, [copyKey]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Safari ends a composition's keydown with keyCode 229 and isComposing already false.
    if (saveOn === "change" || event.nativeEvent.isComposing || event.keyCode === 229) return;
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
