import { copy } from "@nextrole/shared";
import { RepeatIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useBackCloses } from "./history-layers";
import { NestedLayer } from "./nested-layer";
import { useReturnFocus } from "./return-focus";

const icons = { delete: Trash2Icon, discard: TriangleAlertIcon, repeat: RepeatIcon };

export interface ConfirmChoice {
  label: string;
  onSelect: () => void;
}

type Confirming = { confirmLabel: string; onConfirm: () => void; choices?: never } | { choices: readonly ConfirmChoice[]; confirmLabel?: never; onConfirm?: never };

type ConfirmDialogProps = Confirming & {
  open: boolean;
  title: ReactNode;
  body?: ReactNode;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  purpose?: keyof typeof icons;
  cancelToField?: boolean;
  onCancel: () => void;
  children?: ReactNode;
};

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = copy.common.cancel,
  confirmDisabled,
  purpose = "delete",
  cancelToField = false,
  onConfirm,
  choices,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const Icon = icons[purpose];
  const focus = useReturnFocus(open);
  const cancelled = useRef(false);
  const cancel = () => {
    cancelled.current = true;
    onCancel();
  };
  useBackCloses(open ? 1 : 0, cancel);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next || !open) return;
        cancel();
      }}
    >
      <AlertDialogContent
        ref={focus.ref}
        {...(body ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focus.restore(cancelToField && cancelled.current);
          cancelled.current = false;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogMedia data-purpose={purpose}>
            <Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {body && <AlertDialogDescription>{body}</AlertDialogDescription>}
          <NestedLayer>{children}</NestedLayer>
        </AlertDialogHeader>
        {choices ? (
          <AlertDialogFooter data-stacked="">
            {choices.map((choice) => (
              <Button key={choice.label} variant="outline" onClick={() => open && choice.onSelect()}>
                {choice.label}
              </Button>
            ))}
            <AlertDialogCancel variant="ghost">{cancelLabel}</AlertDialogCancel>
          </AlertDialogFooter>
        ) : (
          <AlertDialogFooter data-fill-row="">
            <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={confirmDisabled}
              onClick={(event) => {
                event.preventDefault();
                if (open) onConfirm();
              }}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
