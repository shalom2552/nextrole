import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function FoldButton({ open, className, children, ...props }: ComponentProps<"button"> & { open: boolean }) {
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <button type="button" aria-expanded={open} className={cn("-ms-button-x flex items-center gap-group-gap rounded-item px-button-x text-left max-md:min-h-button-hit", className)} {...props}>
      {children}
      <Chevron aria-hidden className="size-icon text-faint" />
    </button>
  );
}
