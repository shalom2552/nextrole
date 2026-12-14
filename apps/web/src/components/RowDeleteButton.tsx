import { copy } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import type { MouseEvent } from "react";
import { IconButton } from "./IconButton";

interface RowDeleteButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

const settleMs = 500;

let pressedAt = Number.NEGATIVE_INFINITY;

export function RowDeleteButton({ label, disabled, onClick }: RowDeleteButtonProps) {
  const press = (event: MouseEvent) => {
    if (event.detail > 0) {
      if (event.timeStamp - pressedAt < settleMs) return;
      pressedAt = event.timeStamp;
    }
    onClick();
  };
  return (
    <IconButton
      label={copy.common.components.rowDelete.label(label)}
      tooltip={copy.common.delete}
      icon={Trash2Icon}
      size="icon-sm"
      tone="default"
      className="hover:text-destructive! row-idle:unseen row-rest:opacity-idle"
      disabled={disabled}
      data-row-delete=""
      onClick={press}
    />
  );
}
