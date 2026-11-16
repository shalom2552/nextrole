import { HammerIcon } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Page } from "@/components/Page";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <Page title={title} layout="collection">
      <EmptyState icon={HammerIcon} title="Coming soon" description="This part of the app isn't built yet." />
    </Page>
  );
}
