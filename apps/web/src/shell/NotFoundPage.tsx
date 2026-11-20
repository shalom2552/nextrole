import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { FileQuestionIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";

export function NotFoundPage({ home }: { home: { path: string; label: string } }) {
  return (
    <Page title={copy.app.notFound.pageTitle} layout="collection">
      <EmptyState icon={FileQuestionIcon} title={copy.app.notFound.title} description={copy.app.notFound.description}>
        <Button variant="outline" asChild>
          <Link to={home.path}>{copy.app.notFound.goTo(home.label)}</Link>
        </Button>
      </EmptyState>
    </Page>
  );
}
