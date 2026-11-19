import { copy } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { IconButton } from "./IconButton";

interface RowDeleteButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

export function RowDeleteButton({ label, disabled, onClick }: RowDeleteButtonProps) {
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
      onClick={onClick}
    />
  );
}
