import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, children }: EmptyStateProps) {
  return (
    <div className="mx-auto flex max-w-column flex-col items-center gap-stacked-gap px-page py-message-y text-center">
      <Icon aria-hidden className="size-empty-icon text-faint" />
      <div className="flex flex-col gap-rows">
        <p className="text-row-title">{title}</p>
        {description && <p className="text-body text-faint">{description}</p>}
      </div>
      {children}
    </div>
  );
}
