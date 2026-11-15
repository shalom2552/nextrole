import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "../api/client";
import { EmptyState } from "./EmptyState";

// What a list, card or page shows when its data failed to load.
export function LoadError({ title, error, onRetry }: { title: string; error: unknown; onRetry: () => void }) {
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
