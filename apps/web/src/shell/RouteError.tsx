import { copy } from "@nextrole/shared";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";

const title = copy.app.routeError.title;
// A render error is a bug, not a failed request, so the way out is another page rather than the connection.
const wayOut = copy.app.routeError.wayOut;

// A page that failed to render, inside the shell, so the nav still leads elsewhere. Retry renders it again.
export function PageError({ error, reset }: ErrorComponentProps) {
  return (
    <Page title={copy.app.routeError.pageTitle} layout="collection">
      <LoadError title={title} error={error} fallback={wayOut} onRetry={reset} />
    </Page>
  );
}

// The shell itself failed, so there is no nav to leave by: Retry loads the app again.
export function AppError({ error }: ErrorComponentProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <LoadError title={title} error={error} onRetry={() => window.location.reload()} />
    </main>
  );
}
