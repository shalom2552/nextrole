import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type FoldButtonProps = ComponentProps<"button"> & { open: boolean; controls: string; opensBelow?: boolean };

export function FoldButton({ open, controls, opensBelow = false, className, children, ...props }: FoldButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      className={cn("-ms-button-x flex items-center gap-group-gap rounded-item px-button-x text-start pointer-coarse:min-h-button-hit", className)}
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
