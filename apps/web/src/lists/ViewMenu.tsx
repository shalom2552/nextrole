import { type SavedView, viewNameLimit, copy } from "@nextrole/shared";
import { StarIcon, Trash2Icon } from "lucide-react";
import { type ReactElement, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { InlineField } from "../components/InlineField";
import { isComposing, LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { MenuRows, PickerAction, PickerFooterAction } from "../components/picker/PickerMenu";
import { pickerBox } from "../components/picker/PickerSearch";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { showErrorToast } from "../undo/undo";

type ViewTab = Pick<SavedView, "id" | "name">;

export interface ViewMenuActions {
  onMakeDefault?: () => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onRename: (name: string) => Promise<unknown>;
}

interface ViewMenuProps extends ViewMenuActions {
  view: ViewTab;
  naming: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
}

const title = copy.lists.views.options;

export function ViewMenu({ view, open, onOpenChange, trigger, ...actions }: ViewMenuProps) {
  const commitName = useRef<(() => Promise<boolean>) | null>(null);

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

interface AllMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  onMakeDefault: () => Promise<boolean>;
}

export function AllMenu({ open, onOpenChange, trigger, onMakeDefault }: AllMenuProps) {
  return (
    <PickerSurface open={open} onOpenChange={onOpenChange} title={title} trigger={trigger} slot="view-menu" className="w-view-menu">
      {(touch) => (
        <MenuRows label={title}>
          <PickerAction icon={StarIcon} label={copy.lists.views.makeDefault} touch={touch} onSelect={() => void onMakeDefault().then((done) => done && onOpenChange(false))} />
        </MenuRows>
      )}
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

function ViewMenuBody({ view, naming, touch, close, commitName, onMakeDefault, onDelete, onRename }: ViewMenuBodyProps) {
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

  useLayoutEffect(() => {
    if (phone) return;
    name.current?.focus({ preventScroll: true });
    name.current?.select();
  }, [phone]);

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
      if (!shown.current) showErrorToast(error, copy.lists.views.renameError);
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
              aria-label={copy.lists.views.name}
              maxLength={viewNameLimit}
              value={control.value}
              aria-invalid={control.invalid || undefined}
              aria-describedby={control.describedBy}
              onChange={(event) => control.onChange(event.target.value)}
              onFocus={(event) => {
                if (!selectOnFocus.current) return;
                selectOnFocus.current = false;
                const field = event.currentTarget;
                requestAnimationFrame(() => field.select());
              }}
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
      <MenuRows label={title}>
        {onMakeDefault && <PickerAction icon={StarIcon} label={copy.lists.views.makeDefault} touch={touch} disabled={busy} onSelect={() => void run(onMakeDefault, true)} />}
        <PickerFooterAction icon={Trash2Icon} label={copy.lists.views.delete} touch={touch} disabled={busy} destructive onSelect={() => void run(onDelete, true)} />
      </MenuRows>
    </div>
  );
}
