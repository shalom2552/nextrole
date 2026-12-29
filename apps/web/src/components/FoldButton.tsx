import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type FoldButtonProps = ComponentProps<"button"> & { open: boolean; controls: string; opensBelow?: boolean; row?: boolean };

export function FoldButton({ open, controls, opensBelow = false, row = false, className, children, ...props }: FoldButtonProps) {
  return (
    <button
      type="button"
      data-slot={row ? "fold-row" : undefined}
      aria-expanded={open}
      className={cn("flex items-center text-start", !row && "-ms-button-x gap-group-gap rounded-item px-button-x pointer-coarse:min-h-button-hit", className)}
      {...props}
      aria-controls={open ? controls : undefined}
    >
      {children}
      <ChevronDownIcon
        aria-hidden
        data-slot="fold-chevron"
        className={cn("size-icon shrink-0 text-faint transition-transform duration-(--duration-surface)", open ? (opensBelow ? "rotate-180" : "rotate-0") : opensBelow ? "rotate-0" : "-rotate-90")}
      />
    </button>
  );
}
