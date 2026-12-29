import { copy } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AddButtonProps extends Omit<ComponentProps<typeof Button>, "children" | "variant" | "size" | "className"> {
  iconOnly?: boolean;
}

export function AddButton({ iconOnly = false, ...props }: AddButtonProps) {
  return (
    <Button
      variant="outline"
      size="sm"
      data-add-chip={iconOnly ? "icon" : ""}
      className={cn("h-chip border-dashed text-chip text-muted-foreground", iconOnly ? "w-chip px-0" : "px-chip-x")}
      {...props}
    >
      <PlusIcon />
      {!iconOnly && copy.common.add}
    </Button>
  );
}
