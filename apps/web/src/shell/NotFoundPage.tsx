import { Link } from "@tanstack/react-router";
import { FileQuestionIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";

export function NotFoundPage({ home }: { home: { path: string } }) {
  return (
    <Page title="Page not found" layout="collection">
      <EmptyState icon={FileQuestionIcon} title="Page not found">
        <Button variant="outline" size="sm" asChild>
          <Link to={home.path}>Go home</Link>
        </Button>
      </EmptyState>
    </Page>
  );
}
