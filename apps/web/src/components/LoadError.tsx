import { copy } from "@nextrole/shared";
import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { retryReason } from "../api/client";
import { type LoadingQuery, loadFailure } from "../api/query-client";
import { EmptyState } from "./EmptyState";

interface LoadedProps<T> {
  query: LoadingQuery<T>;
  title: string;
  loading: ReactNode;
  inline?: boolean;
  className?: string;
  children: (data: T) => ReactNode;
}

export function Loaded<T>({ query, title, loading, inline, className, children }: LoadedProps<T>) {
  const failure = loadFailure(query);
  if (failure) return <LoadError title={title} error={failure} onRetry={() => void query.refetch()} inline={inline} className={className} />;
  return query.data === undefined ? loading : children(query.data);
}

const blockSizes = { row: "h-loading-row w-full", list: "h-loading-list", card: "h-loading-card" };

export function LoadingBlock({ size, className }: { size: keyof typeof blockSizes; className?: string }) {
  return <Skeleton role="status" aria-label={copy.common.loadingLabel} className={cn(blockSizes[size], className)} />;
}

interface LoadErrorProps {
  title: string;
  error: unknown;
  onRetry: () => void;
  inline?: boolean;
  fallback?: string;
  className?: string;
}

export function LoadError({ title, error, onRetry, inline = false, fallback = copy.common.unexpectedError, className }: LoadErrorProps) {
  if (inline) {
    const reason = retryReason(error, title);
    return (
      <div role="alert" className={cn("flex min-w-0 items-center gap-buttons", className)}>
        <div className="flex min-w-0 flex-1 flex-col gap-rows">
          <p className="text-body text-destructive">{title}</p>
          {reason !== title && <p className="text-caption text-muted-foreground">{reason}</p>}
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          {copy.common.retry}
        </Button>
      </div>
    );
  }
  return (
    <div role="alert" className={className}>
      <EmptyState icon={TriangleAlertIcon} title={title} description={retryReason(error, fallback)}>
        <Button variant="outline" onClick={onRetry}>
          {copy.common.retry}
        </Button>
      </EmptyState>
    </div>
  );
}
