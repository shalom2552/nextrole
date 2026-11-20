import { copy } from "@nextrole/shared";
import { HammerIcon } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Page } from "@/components/Page";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <Page title={title} layout="collection">
      <EmptyState icon={HammerIcon} title={copy.app.placeholder.title} description={copy.app.placeholder.description} />
    </Page>
  );
}
