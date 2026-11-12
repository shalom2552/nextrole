import { Page } from "@/components/Page";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <Page title={title} layout="collection">
      <p className="p-page text-muted-foreground">Coming soon.</p>
    </Page>
  );
}
