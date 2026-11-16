import { type FixedList, fixedLists } from "@nextrole/shared";
import { LockIcon } from "lucide-react";
import { PageSection } from "../components/Page";
import { TitledCard } from "../components/TitledCard";
import { OptionBadge } from "../option-lists/OptionBadge";

export function FixedListsSection({ lists = fixedLists }: { lists?: readonly FixedList[] }) {
  return (
    <PageSection id="built-in" title="Built-in" description="These drive the app's automatic logic, so they can't be edited.">
      {lists.map((list) => (
        <TitledCard key={list.slug} title={list.title} level={3} compact titleIcon={<LockIcon aria-hidden className="size-icon shrink-0 text-faint" />}>
          <div className="flex flex-col gap-label">
            {/* Every value shows, wrapping: the point of the card is the whole set, so no "+N". */}
            <ul className="flex flex-wrap gap-chips">
              {list.values.map((entry) => (
                <li key={entry.value} className="flex max-w-full">
                  <OptionBadge name={entry.label} hex={undefined} />
                </li>
              ))}
            </ul>
            <p className="text-help text-muted-foreground">{list.why}</p>
          </div>
        </TitledCard>
      ))}
    </PageSection>
  );
}
