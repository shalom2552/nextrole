import { type FocusEvent, type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// "commit": edits stay a draft until Enter or leaving the field saves them; Escape puts the saved value back (typed
// values). "change": every change saves at once (choices: a checkbox, a picker).
export type InlineSaveOn = "commit" | "change";

// What the control inside gets.
export interface InlineFieldControl<T> {
  id: string;
  // The draft while there is one, else the saved value.
  value: T;
  invalid: boolean;
  // The error message's id while there is one.
  describedBy: string | undefined;
  onChange: (value: T) => void;
  // Saves now, the given value or else the draft: for a control with its own moment of choice (a native color picker
  // closing).
  commit: (...value: [T] | []) => void;
}

interface InlineFieldProps<T> {
  value: T;
  // Saves a value; resolves to why it was not saved (shown at the field, the draft kept), or null once `value` holds it.
  onSave: (value: T) => string | null | Promise<string | null>;
  saveOn?: InlineSaveOn;
  equals?: (a: T, b: T) => boolean;
  // Given, a value `onSave` refuses is put back to the saved one and the reason goes here, instead of staying as a
  // draft with an error under the field.
  onReject?: (message: string) => void;
  // An error found outside the field, such as an unsaved record's check on Save; the field's own error wins.
  error?: string;
  id?: string;
  className?: string;
  children: (control: InlineFieldControl<T>) => ReactNode;
}

// A value edited in place: its control reads as plain text until pointed at or focused (the look is bound in
// `index.css` on `data-slot="inline-field"`), and saves on its own, with no Save button or edit mode.
export function InlineField<T>({ value, onSave, saveOn = "commit", equals = Object.is, onReject, error: outsideError, id, className, children }: InlineFieldProps<T>) {
  const ownId = useId();
  const controlId = id ?? ownId;
  const errorId = `${controlId}-error`;
  const [draft, setDraftState] = useState<{ value: T } | null>(null);
  const [ownError, setError] = useState<string | null>(null);
  const error = ownError ?? outsideError ?? null;
  // The draft as last typed and the value being saved, read by handlers that run before a render catches up.
  const latest = useRef<{ value: T } | null>(null);
  const saving = useRef<{ value: T } | null>(null);

  function setDraft(next: { value: T } | null) {
    latest.current = next;
    setDraftState(next);
  }

  async function save(next: T) {
    if (equals(next, value)) {
      setDraft(null);
      setError(null);
      return;
    }
    if (saving.current && equals(saving.current.value, next)) return;
    saving.current = { value: next };
    let failure: string | null;
    try {
      failure = await onSave(next);
      if (failure && onReject) {
        saving.current = null;
        setDraft(null);
        setError(null);
        onReject(failure);
        return;
      }
    } catch (thrown) {
      failure = thrown instanceof Error ? thrown.message : "Could not save.";
    }
    saving.current = null;
    setError(failure);
    if (!failure && latest.current && equals(latest.current.value, next)) setDraft(null);
  }

  function commit(...given: [T] | []) {
    if (given.length === 1) setDraft({ value: given[0] });
    if (latest.current) void save(latest.current.value);
  }

  function onChange(next: T) {
    setDraft({ value: next });
    setError(null);
    if (saveOn === "change") void save(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (saveOn === "change" || event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && latest.current) {
      setDraft(null);
      setError(null);
      return;
    }
    if (event.key !== "Enter" || !(event.target instanceof HTMLElement)) return;
    // In multi-line text Enter is a new line; Ctrl+Enter saves.
    const multiline = event.target instanceof HTMLTextAreaElement || event.target.isContentEditable;
    if (multiline && !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    event.target.blur();
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (saveOn === "change" || event.currentTarget.contains(event.relatedTarget)) return;
    commit();
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears keys and focus bubbling up from the control inside.
    <div
      data-slot="inline-field"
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
        <p id={errorId} role="alert" className="mt-label text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
