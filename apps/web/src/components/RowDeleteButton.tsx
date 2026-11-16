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
      label={`Delete ${label}`}
      tooltip="Delete"
      icon={Trash2Icon}
      size="icon-sm"
      tone="default"
      className="hover:text-destructive! row-idle:invisible row-rest:opacity-idle"
      disabled={disabled}
      data-row-delete=""
      onClick={onClick}
    />
  );
}
