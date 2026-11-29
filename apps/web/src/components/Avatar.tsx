import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word !== "")
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}

export function Avatar({ name, icon: Icon, className }: { name: string | null; icon: LucideIcon; className?: string }) {
  const letters = name === null ? "" : initials(name);
  const disc = "flex size-avatar shrink-0 items-center justify-center rounded-full";
  if (letters !== "") {
    return (
      <span aria-hidden className={cn(disc, "bg-primary-tint text-chip text-primary-ink", className)}>
        {letters}
      </span>
    );
  }
  return (
    <span aria-hidden className={cn(disc, "border bg-surface-2 text-muted-foreground", className)}>
      <Icon className="size-icon" />
    </span>
  );
}
