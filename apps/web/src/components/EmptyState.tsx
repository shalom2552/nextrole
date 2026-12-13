import type { LucideIcon } from "lucide-react";
import { createContext, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const InCard = createContext(false);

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

interface CardStateProps {
  title: string;
  description?: string | undefined;
  role?: "alert";
  children?: ReactNode;
}

export function CardState({ title, description, role, children }: CardStateProps) {
  return (
    <div role={role} data-slot="card-state" className="flex flex-col items-start gap-stacked-gap p-card">
      <div className="flex flex-col gap-rows">
        <p className="text-row-title">{title}</p>
        {description && <p className="text-caption text-faint">{description}</p>}
      </div>
      {children && (
        <div data-fill-row className="flex w-full">
          {children}
        </div>
      )}
    </div>
  );
}
