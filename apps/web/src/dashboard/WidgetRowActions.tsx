import type { LucideIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { IconButton } from "../components/IconButton";
import { showErrorToast } from "../undo/undo";

export interface RowWrite {
  busy: boolean;
  run(write: () => Promise<unknown>, failed?: string): void;
}

export function useRowWrite(): RowWrite {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback((write: () => Promise<unknown>, failed?: string) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    void write()
      .catch((error: unknown) => {
        if (failed !== undefined) showErrorToast(error, failed);
      })
      .finally(() => {
        pending.current = false;
        setBusy(false);
      });
  }, []);
  return useMemo(() => ({ busy, run }), [busy, run]);
}

export function WidgetRowActions({ children }: { children: ReactNode }) {
  return (
    <span data-slot="widget-row-actions" className="flex shrink-0 items-center">
      {children}
    </span>
  );
}

interface RowActionButtonProps extends Omit<ComponentProps<typeof IconButton>, "label" | "tooltip" | "icon"> {
  write: RowWrite;
  action: string;
  label: string;
  tooltip: string;
  icon: LucideIcon;
  onPress?: () => void;
}

export function RowActionButton({ write, action, label, tooltip, icon, onPress, onClick, onKeyDown, ...props }: RowActionButtonProps) {
  return (
    <IconButton
      {...props}
      label={label}
      tooltip={tooltip}
      icon={icon}
      data-row-action={action}
      aria-disabled={write.busy || undefined}
      onKeyDown={(event) => {
        if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        onKeyDown?.(event);
      }}
      onClick={(event) => {
        if (write.busy) return;
        onClick?.(event);
        onPress?.();
      }}
    />
  );
}
