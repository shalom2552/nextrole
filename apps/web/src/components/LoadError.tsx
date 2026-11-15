import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./EmptyState";

// What a list, card or page shows when its data failed to load.
export function LoadError({ title, error, onRetry }: { title: string; error: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState icon={TriangleAlertIcon} title={title} description={error}>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </EmptyState>
    </div>
  );
}
