import { copy } from "@nextrole/shared";
import { Trash2Icon, TriangleAlertIcon } from "lucide-react";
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
import { useReturnFocus } from "./return-focus";

const icons = { delete: Trash2Icon, discard: TriangleAlertIcon };

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  purpose?: keyof typeof icons;
  // Cancel goes back to the text field the user was in as the dialog opened, caret at the end, if it is still there.
  cancelToField?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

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
  onCancel,
  children,
}: ConfirmDialogProps) {
  const Icon = icons[purpose];
  const focus = useReturnFocus(open);
  const cancelled = useRef(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next || !open) return;
        cancelled.current = true;
        onCancel();
      }}
    >
      <AlertDialogContent
        ref={focus.ref}
        // Radix warns of a dialog with no description unless told there is none.
        {...(body ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focus.restore(cancelToField && cancelled.current);
          cancelled.current = false;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {body && <AlertDialogDescription>{body}</AlertDialogDescription>}
          {children}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={confirmDisabled}
            onClick={(event) => {
              // The action is a Radix close button: kept from closing, so only Cancel and Escape reach onOpenChange as a
              // cancel, and the caller closes the dialog once it has acted.
              event.preventDefault();
              if (open) onConfirm();
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
