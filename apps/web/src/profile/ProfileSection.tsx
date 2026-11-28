import { copy } from "@nextrole/shared";
import { HammerIcon } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { RowsCard } from "../components/RowsCard";

export function ProfileSection() {
  return (
    <RowsCard>
      <EmptyState icon={HammerIcon} title={copy.app.placeholder.title} description={copy.app.placeholder.description} />
    </RowsCard>
  );
}
