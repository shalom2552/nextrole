import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  role?: "alert";
  className?: string;
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, role, className, children }: EmptyStateProps) {
  return (
    <div role={role} className={cn("mx-auto flex max-w-column flex-col items-center gap-stacked-gap px-edge py-message-y text-center md:my-auto", className)}>
      <Icon aria-hidden className="size-empty-icon text-faint" />
      <div className="flex flex-col gap-rows">
        <p className="text-row-title">{title}</p>
        <p className="text-body text-faint">{description}</p>
      </div>
      {children && (
        <div data-fill-row className="flex w-full justify-center">
          {children}
        </div>
      )}
    </div>
  );
}
