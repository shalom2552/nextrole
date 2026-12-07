import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function FoldButton({ open, controls, className, children, ...props }: ComponentProps<"button"> & { open: boolean; controls: string }) {
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <button
      type="button"
      aria-expanded={open}
      className={cn("-ms-button-x flex items-center gap-group-gap rounded-item px-button-x text-start pointer-coarse:min-h-button-hit", className)}
      {...props}
      aria-controls={open ? controls : undefined}
    >
      {children}
      <Chevron aria-hidden className="size-icon text-faint" />
    </button>
  );
}
