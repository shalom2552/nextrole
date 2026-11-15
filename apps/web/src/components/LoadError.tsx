import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "../api/client";
import { EmptyState } from "./EmptyState";

interface LoadErrorProps {
  title: string;
  error: unknown;
  onRetry: () => void;
  // One line, for a small part of a page (a panel section, a popover) where a full message would crowd it.
  inline?: boolean;
}

// What a list, card or page shows when its data failed to load.
export function LoadError({ title, error, onRetry, inline = false }: LoadErrorProps) {
  if (inline) {
    return (
      <div role="alert" className="flex min-w-0 items-center gap-buttons">
        <p className="min-w-0 flex-1 text-body text-destructive">{errorMessage(error, `${title}.`)}</p>
        <Button variant="outline" size="xs" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  return (
    <div role="alert">
      <EmptyState icon={TriangleAlertIcon} title={title} description={errorMessage(error, "Something went wrong. Try again.")}>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </EmptyState>
    </div>
  );
}
