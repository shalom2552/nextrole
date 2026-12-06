import { copy } from "@nextrole/shared";
import { TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useContext } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { errorReason } from "../api/client";
import { type LoadingQuery, loadFailure } from "../api/query-client";
import { CardState, EmptyState, InCard } from "./EmptyState";

interface LoadedProps<T> {
  query: LoadingQuery<T>;
  title: string;
  loading: ReactNode;
  inline?: boolean;
  reasonOnly?: boolean;
  className?: string;
  children: (data: T) => ReactNode;
}

export function Loaded<T>({ query, title, loading, inline, reasonOnly, className, children }: LoadedProps<T>) {
  const failure = loadFailure(query);
  if (failure) return <LoadError title={title} error={failure} onRetry={() => void query.refetch()} inline={inline} reasonOnly={reasonOnly} className={className} />;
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
  reasonOnly?: boolean;
  fallback?: string;
  className?: string;
}

export function LoadError({ title, error, onRetry, inline = false, reasonOnly = false, fallback = copy.common.shortReason.wentWrong, className }: LoadErrorProps) {
  const reason = errorReason(error);
  const inCard = useContext(InCard);
  const retry = (
    <Button variant="outline" onClick={onRetry}>
      {copy.common.retry}
    </Button>
  );
  if (inline) {
    return (
      <div role="alert" className={cn("flex min-w-0 items-center gap-buttons", className)}>
        <p className="flex min-w-0 flex-1 text-body">
          <span className={reasonOnly ? "sr-only" : "min-w-0 truncate text-row-title"}>{title}</span>
          <span className={reasonOnly ? "min-w-0 truncate text-faint" : "sr-only"}>{reason ?? fallback}</span>
        </p>
        {retry}
      </div>
    );
  }
  if (inCard) {
    return (
      <CardState role="alert" title={title} description={reason ?? fallback}>
        {retry}
      </CardState>
    );
  }
  return (
    <EmptyState role="alert" className={className} icon={TriangleAlertIcon} title={title} description={reason ?? fallback}>
      {retry}
    </EmptyState>
  );
}
