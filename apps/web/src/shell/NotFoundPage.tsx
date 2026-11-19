import { Link } from "@tanstack/react-router";
import { FileQuestionIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";

export function NotFoundPage({ home }: { home: { path: string; label: string } }) {
  return (
    <Page title="Page not found" layout="collection">
      <EmptyState icon={FileQuestionIcon} title="This page doesn't exist" description="The link may be old or mistyped.">
        <Button variant="outline" asChild>
          <Link to={home.path}>{`Go to ${home.label}`}</Link>
        </Button>
      </EmptyState>
    </Page>
  );
}
