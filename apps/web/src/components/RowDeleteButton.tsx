import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface RowDeleteButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

export function RowDeleteButton({ label, disabled, onClick }: RowDeleteButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="hover:text-destructive! row-idle:invisible row-rest:opacity-idle" aria-label={`Delete ${label}`} disabled={disabled} onClick={onClick}>
          <Trash2Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Delete</TooltipContent>
    </Tooltip>
  );
}
