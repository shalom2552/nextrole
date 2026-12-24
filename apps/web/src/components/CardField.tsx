import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { matchesChord } from "@/lib/chord";
import { cn } from "@/lib/utils";
import { ownChords } from "../commands/keys";
import { useBelow } from "../hooks/use-below";
import { FoldWell } from "./FoldWell";
import { useNestedLayer } from "./nested-layer";
import { PickerSurface } from "./picker/PickerSurface";
import { PickerTrigger } from "./picker/PickerTrigger";
import { RecordProperty } from "./RecordLayout";
import { pressedOn } from "./ResponsiveDialog";
import { useUnsavedDraft } from "./UnsavedChangesGuard";

interface CardTrigger {
  text: string | undefined;
  placeholder: string;
  name?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

interface CardFieldProps<Value, Draft> {
  id: string;
  label: string;
  slot: string;
  value: Value;
  draftOf: (value: Value) => Draft;
  valueFrom: (draft: Draft) => Value;
  same: (a: Value, b: Value) => boolean;
  trigger: (shown: Value) => CardTrigger;
  layout?: "labelled" | "property" | "bare";
  labels?: string;
  beside?: ReactNode;
  off?: boolean;
  instant?: boolean;
  foldsOnPhone?: boolean;
  offSwitch?: RefObject<HTMLElement | null>;
  onSave: (next: Value) => unknown;
  children: (draft: Draft, edit: (patch: Partial<Draft>) => void) => ReactNode;
}

export function CardField<Value, Draft extends object>({
  id,
  label,
  slot,
  value,
  draftOf,
  valueFrom,
  same,
  trigger: triggerOf,
  layout = "labelled",
  labels = id,
  beside,
  off = false,
  instant = false,
  foldsOnPhone = true,
  offSwitch,
  onSave,
  children,
}: CardFieldProps<Value, Draft>) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const below = useBelow("md");
  const nested = useNestedLayer();
  const folds = (below || nested) && foldsOnPhone;
  if (off && (open || draft)) {
    setOpen(false);
    setDraft(null);
  }
  const shownDraft = draft ?? draftOf(value);
  const shown = draft ? valueFrom(draft) : value;
  const wellId = `${id}-well`;

  const pending = useRef<{ value: Value } | null>(null);
  const sent = useRef<Draft | null>(null);
  pending.current = draft && !off && draft !== sent.current && !instant && !same(shown, value) ? { value: shown } : null;
  const opened = useRef<{ value: Value } | null>(null);
  const save = useRef(onSave);
  save.current = onSave;

  function commit() {
    const next = pending.current;
    pending.current = null;
    opened.current = null;
    if (next) void send(next.value);
    else if (draft !== sent.current) setDraft(null);
  }

  async function send(next: Value) {
    sent.current = draft;
    try {
      await save.current(next);
    } finally {
      setDraft((now) => (now === draft ? null : now));
    }
  }

  function revert() {
    const back = opened.current;
    opened.current = null;
    pending.current = null;
    setDraft(null);
    if (instant && back && !same(value, back.value)) save.current(back.value);
  }

  useUnsavedDraft({
    unsaved: () => pending.current !== null,
    save: async () => {
      commit();
      return true;
    },
  });

  const commitLater = useRef(commit);
  commitLater.current = commit;
  useLayoutEffect(() => () => commitLater.current(), []);

  const root = useRef<HTMLDivElement>(null);
  const pressedInside = useRef(false);
  const leaving = useRef<number | undefined>(undefined);
  const leave = useRef(() => {});
  leave.current = () => {
    if (!root.current || root.current.closest("[hidden]")) return;
    commit();
    setOpen(false);
  };

  useEffect(() => {
    if (!folds || !open) return;
    const forget = () => {
      pressedInside.current = false;
    };
    const pressed = (event: PointerEvent) => {
      if (!pressedInside.current && !pressedOn(event, offSwitch?.current)) leave.current();
    };
    document.addEventListener("pointerdown", forget, true);
    document.addEventListener("keydown", forget, true);
    document.addEventListener("pointerdown", pressed);
    return () => {
      window.clearTimeout(leaving.current);
      document.removeEventListener("pointerdown", forget, true);
      document.removeEventListener("keydown", forget, true);
      document.removeEventListener("pointerdown", pressed);
    };
  }, [folds, open, offSwitch]);

  function blurred() {
    if (!folds || !open) return;
    window.clearTimeout(leaving.current);
    leaving.current = window.setTimeout(() => {
      const inside = [root, offSwitch].some((part) => part?.current?.contains(document.activeElement));
      if (!document.hasFocus() || pressedInside.current || inside) return;
      leave.current();
    });
  }

  function edit(patch: Partial<Draft>) {
    const next = { ...shownDraft, ...patch };
    setDraft(next);
    if (instant) save.current(valueFrom(next));
  }

  function change(next: boolean) {
    if (next) opened.current = { value };
    else commit();
    setOpen(next);
  }

  const cancel = useRef<(event: KeyboardEvent) => void>(() => {});
  cancel.current = (event) => {
    if (!matchesChord(event, ownChords.cancelEdit) || !(event.target instanceof Node) || !root.current?.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    revert();
    setOpen(false);
    document.getElementById(id)?.focus();
  };

  useEffect(() => {
    if (!folds || !open) return;
    const onKeyDown = (event: KeyboardEvent) => cancel.current(event);
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [folds, open]);

  const { text, placeholder, name, invalid, describedBy, className } = triggerOf(shown);
  const trigger = (
    <PickerTrigger
      id={id}
      text={text}
      placeholder={placeholder}
      aria-label={name}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn(
        className,
        folds && "**:data-[slot=picker-chevron]:transition-transform **:data-[slot=picker-chevron]:duration-(--duration-surface)",
        folds && open && "**:data-[slot=picker-chevron]:rotate-180",
      )}
      {...(folds && { "aria-expanded": open, "aria-controls": open ? wellId : undefined, onClick: () => change(!open) })}
    />
  );
  const controls = children(shownDraft, edit);

  const control = off ? null : folds ? (
    trigger
  ) : (
    <PickerSurface
      open={open}
      onOpenChange={change}
      title={label}
      slot={`${slot}-popover`}
      keepOpenOn={offSwitch}
      onEscape={revert}
      className="w-[clamp(var(--spacing-relation-picker),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] p-well"
      trigger={trigger}
    >
      {() => (
        <fieldset id={wellId} aria-label={label} data-fill-row="" data-field-look="" className="m-0 flex min-w-0 flex-col gap-well border-0 p-0">
          {controls}
        </fieldset>
      )}
    </PickerSurface>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape, focus and presses from the controls inside.
    <div
      ref={root}
      data-slot={`${slot}-fields`}
      data-editing={open || undefined}
      className="flex min-w-0 flex-col"
      onBlur={blurred}
      onFocus={() => window.clearTimeout(leaving.current)}
      onPointerDownCapture={() => {
        pressedInside.current = true;
      }}
    >
      {layout === "property" && (
        <RecordProperty label={label} htmlFor={labels}>
          <div className="flex min-w-0 items-center gap-buttons">
            {control && (
              <div data-slot="inline-field" className="min-w-0 flex-1">
                {control}
              </div>
            )}
            {beside}
          </div>
        </RecordProperty>
      )}
      {layout === "labelled" && (
        <>
          <label htmlFor={labels} className="mb-label text-field-label text-faint">
            {label}
          </label>
          {control}
        </>
      )}
      {layout === "bare" && control}
      <FoldWell open={folds && open} id={wellId} label={label} scrollOnOpen fieldLook className="mt-label flex flex-col gap-well rounded-panel bg-panel-tint p-well">
        {controls}
      </FoldWell>
    </div>
  );
}
