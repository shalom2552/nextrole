import { type SavedView, viewNameLimit } from "@jobtracker/shared";
import { CopyPlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { type ReactElement, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { InlineField } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { PickerAction } from "../components/picker/PickerMenu";
import { pickerBox } from "../components/picker/PickerSearch";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { showErrorToast } from "../undo/undo";

export type ViewTab = Pick<SavedView, "id" | "name">;

// Each resolves true once done; a failure is shown by whoever made the action (a toast), so the menu only stays open.
export interface ViewMenuActions {
  // Given on a phone while the list differs from the view, where the tab row has no room for Reset.
  onReset?: () => void;
  // Leaves the menu open: the new view's own menu takes over.
  onSaveAsNew: () => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  // Rejects with the api's refusal, shown at the name.
  onRename: (name: string) => Promise<unknown>;
}

interface ViewMenuProps extends ViewMenuActions {
  view: ViewTab;
  // A view just made: its name is a placeholder, so a tap into it selects it to be typed over.
  naming: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
}

const title = "View options";

// A saved view's name, edited in place, and what can be done with the view: a popover, or a sheet on a phone.
export function ViewMenu({ view, open, onOpenChange, trigger, ...actions }: ViewMenuProps) {
  const commitName = useRef<(() => Promise<boolean>) | null>(null);

  // A popover closed by a click outside can be gone before its field hears the blur, so a name still typed saves here.
  function change(next: boolean) {
    if (!next) void commitName.current?.();
    onOpenChange(next);
  }

  return (
    <PickerSurface open={open} onOpenChange={change} title={title} trigger={trigger} slot="view-menu" className="w-view-menu">
      {(inSheet) => <ViewMenuBody view={view} touch={inSheet} close={() => change(false)} commitName={commitName} {...actions} />}
    </PickerSurface>
  );
}

interface ViewMenuBodyProps extends ViewMenuActions {
  view: ViewTab;
  naming: boolean;
  touch: boolean;
  close: () => void;
  commitName: RefObject<(() => Promise<boolean>) | null>;
}

function ViewMenuBody({ view, naming, touch, close, commitName, onReset, onSaveAsNew, onDelete, onRename }: ViewMenuBodyProps) {
  const phone = usePickerSheet().touch;
  const root = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLTextAreaElement>(null);
  const shown = useRef(false);
  const selectOnFocus = useRef(naming);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      commitName.current = null;
    };
  }, [commitName]);

  // Before the popover's own focus on open, which would find no input: the name is a LineInput, a textarea. Selected,
  // so typing replaces it. A phone keeps its keyboard down until the name is tapped.
  useLayoutEffect(() => {
    if (phone) return;
    name.current?.focus({ preventScroll: true });
    name.current?.select();
  }, [phone]);

  // Escape in a name being typed puts it back before it closes the menu. Radix closes a popover from a document capture
  // listener, so only a window one runs first; marking the key handled keeps the popover open.
  useEffect(() => {
    function keepForName(event: KeyboardEvent) {
      if (event.key !== "Escape" || !(event.target instanceof Element)) return;
      if (root.current?.contains(event.target) && event.target.closest("[data-editing]")) event.preventDefault();
    }
    window.addEventListener("keydown", keepForName, true);
    return () => window.removeEventListener("keydown", keepForName, true);
  }, []);

  async function rename(next: string): Promise<string | null> {
    try {
      await onRename(next);
      return null;
    } catch (error) {
      if (!shown.current) showErrorToast(error, "Couldn't rename view.");
      const refusal = error instanceof ApiError ? error.errors?.name : undefined;
      if (refusal) return refusal;
      throw error;
    }
  }

  async function run(action: () => Promise<boolean>, closes: boolean) {
    setBusy(true);
    const done = await action();
    if (shown.current) setBusy(false);
    if (done && closes) close();
  }

  return (
    <div ref={root} className="flex min-h-0 flex-col">
      <InlineField value={view.name} onSave={rename} boxed className="mb-menu-pad">
        {(control) => {
          commitName.current = control.commit;
          return (
            <LineInput
              ref={name}
              id={control.id}
              {...nativeInput.text}
              name={inputName("views", "view-name")}
              aria-label="Name"
              maxLength={viewNameLimit}
              value={control.value}
              aria-invalid={control.invalid || undefined}
              aria-describedby={control.describedBy}
              onChange={(event) => control.onChange(event.target.value)}
              // A tap puts the caret where it lands after focus, so the placeholder name is selected a frame later.
              onFocus={(event) => {
                if (!selectOnFocus.current) return;
                selectOnFocus.current = false;
                const field = event.currentTarget;
                requestAnimationFrame(() => field.select());
              }}
              // Enter saves the name and, once it is saved, closes the menu; a refused name keeps the field.
              onKeyDown={(event) => {
                if (event.key !== "Enter" || isComposing(event)) return;
                void control.commit().then((saved) => {
                  if (saved) close();
                  else name.current?.focus();
                });
              }}
              style={pickerBox(touch)}
              className="md:text-body"
            />
          );
        }}
      </InlineField>
      {onReset && (
        <PickerAction
          icon={RotateCcwIcon}
          label="Reset changes"
          touch={touch}
          disabled={busy}
          onSelect={() => {
            onReset();
            close();
          }}
        />
      )}
      <PickerAction icon={CopyPlusIcon} label="Save as new view" touch={touch} disabled={busy} onSelect={() => void run(onSaveAsNew, false)} />
      <PickerAction icon={Trash2Icon} label="Delete view" touch={touch} disabled={busy} destructive onSelect={() => void run(onDelete, true)} />
    </div>
  );
}
