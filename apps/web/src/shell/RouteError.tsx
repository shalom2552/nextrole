import { copy } from "@nextrole/shared";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { LoadError } from "../components/LoadError";
import { type BarParts, Page, PageBarParts } from "../components/Page";

const title = copy.app.routeError.title;
const wayOut = copy.app.routeError.wayOut;
const noBarParts: BarParts = { end: null };

export function PageError({ error, reset }: ErrorComponentProps) {
  return (
    <PageBarParts value={noBarParts}>
      <Page title={copy.app.routeError.pageTitle} layout="collection">
        <LoadError title={title} error={error} fallback={wayOut} onRetry={reset} />
      </Page>
    </PageBarParts>
  );
}

export function AppError({ error }: ErrorComponentProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <LoadError title={title} error={error} onRetry={() => window.location.reload()} />
    </main>
  );
}
