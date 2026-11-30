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
import { InDialog } from "./picker/in-dialog";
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
          <InDialog value>{children}</InDialog>
        </AlertDialogHeader>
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
      </AlertDialogContent>
    </AlertDialog>
  );
}
