import { copy } from "@nextrole/shared";
import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { errorMessage } from "../api/client";
import { type LoadingQuery, loadFailure } from "../api/query-client";
import { EmptyState } from "./EmptyState";

interface LoadedProps<T> {
  query: LoadingQuery<T>;
  // What failed, as the LoadError's title.
  title: string;
  loading: ReactNode;
  inline?: boolean;
  className?: string;
  children: (data: T) => ReactNode;
}

// A query's data once it has any (until a refetch finds it gone), else its failure with Retry, else `loading`: every
// screen that loads decides the same way (`loadFailure`).
export function Loaded<T>({ query, title, loading, inline, className, children }: LoadedProps<T>) {
  const failure = loadFailure(query);
  if (failure) return <LoadError title={title} error={failure} onRetry={() => void query.refetch()} inline={inline} className={className} />;
  return query.data === undefined ? loading : children(query.data);
}

interface LoadErrorProps {
  title: string;
  error: unknown;
  onRetry: () => void;
  // One line, for a small part of a page (a panel section, a popover) where a full message would crowd it.
  inline?: boolean;
  // Shown for a failure that is not the api's own answer (a page that threw while rendering).
  fallback?: string;
  className?: string;
}

// What a list, card or page shows when its data failed to load.
export function LoadError({ title, error, onRetry, inline = false, fallback = copy.common.unexpectedError, className }: LoadErrorProps) {
  if (inline) {
    return (
      <div role="alert" className={cn("flex min-w-0 items-center gap-buttons", className)}>
        <p className="min-w-0 flex-1 text-body text-destructive">{errorMessage(error, `${title}.`)}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          {copy.common.retry}
        </Button>
      </div>
    );
  }
  return (
    <div role="alert" className={className}>
      <EmptyState icon={TriangleAlertIcon} title={title} description={errorMessage(error, fallback)}>
        <Button variant="outline" onClick={onRetry}>
          {copy.common.retry}
        </Button>
      </EmptyState>
    </div>
  );
}
