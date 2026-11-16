import { Trash2Icon } from "lucide-react";
import { IconButton } from "./IconButton";

interface RowDeleteButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

// `transition` in place of the button's `transition-all`: a fading visibility would keep the button hidden, and
// unfocusable, for the first moment after its row takes focus.
export function RowDeleteButton({ label, disabled, onClick }: RowDeleteButtonProps) {
  return (
    <IconButton
      label={`Delete ${label}`}
      tooltip="Delete"
      icon={Trash2Icon}
      size="icon-sm"
      tone="default"
      className="transition hover:text-destructive! row-idle:invisible row-rest:opacity-idle"
      disabled={disabled}
      data-row-delete=""
      onClick={onClick}
    />
  );
}
