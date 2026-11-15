import { type FocusEvent, type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { errorMessage } from "../api/client";
import { ErrorText } from "./ErrorText";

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
  onReject?: (message: string) => void;
  error?: string;
  id?: string;
  // Keeps the control's own box at rest, where a row of controls should read as controls (Settings).
  boxed?: boolean;
  className?: string;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

export function InlineField<T>({ value, onSave, saveOn = "commit", equals = Object.is, onReject, error: outsideError, id, boxed = false, className, children }: InlineFieldProps<T>) {
  const ownId = useId();
  const controlId = id ?? ownId;
  const errorId = `${controlId}-error`;
  const [draft, setDraftState] = useState<{ value: T } | null>(null);
  const [ownError, setError] = useState<string | null>(null);
  const error = ownError ?? outsideError ?? null;
  // The draft as last typed, the value being saved and the one newer value waiting behind it. Handlers read them before a render catches up.
  const latest = useRef<{ value: T } | null>(null);
  const saving = useRef<{ value: T } | null>(null);
  const queued = useRef<{ value: T } | null>(null);
  const sent = useRef<Promise<boolean>>(Promise.resolve(true));
  const savedValue = useRef(value);
  savedValue.current = value;

  function setDraft(next: { value: T } | null) {
    latest.current = next;
    setDraftState(next);
  }

  // One save at a time: a change made while one is out waits and goes after it, so the last thing the user chose is what ends up saved.
  function save(next: T): Promise<boolean> {
    if (saving.current) {
      queued.current = equals(saving.current.value, next) ? null : { value: next };
      return sent.current;
    }
    if (equals(next, value)) {
      setDraft(null);
      setError(null);
      return Promise.resolve(true);
    }
    sent.current = send(next);
    return sent.current;
  }

  // False only when the field dropped the value unsaved; a failed save keeps it as the draft.
  async function send(next: T): Promise<boolean> {
    saving.current = { value: next };
    let failure: string | null;
    let rejected = false;
    try {
      failure = await onSave(next);
      rejected = Boolean(failure && onReject);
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
    if (rejected && failure && onReject) {
      setDraft(null);
      setError(null);
      onReject(failure);
      return false;
    }
    setError(failure);
    if (!failure && latest.current && equals(latest.current.value, next)) setDraft(null);
    return true;
  }

  function commit(...given: [T] | []): Promise<boolean> {
    if (given.length === 1) setDraft({ value: given[0] });
    return latest.current ? save(latest.current.value) : Promise.resolve(true);
  }

  function onChange(next: T) {
    setDraft({ value: next });
    setError(null);
    if (saveOn === "change") void save(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Safari ends a composition's keydown with keyCode 229 and isComposing already false.
    if (saveOn === "change" || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape" && latest.current) {
      setDraft(null);
      setError(null);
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
