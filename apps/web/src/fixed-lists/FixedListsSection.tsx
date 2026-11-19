import { copy, type FixedList, fixedLists } from "@nextrole/shared";
import { PageSection } from "../components/Page";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { OptionBadge } from "../option-lists/OptionBadge";

export function FixedListsSection({ lists = fixedLists }: { lists?: readonly FixedList[] }) {
  return (
    <PageSection id="built-in" title={copy.optionLists.builtIn.title} description={copy.optionLists.builtIn.description}>
      <RowGroup>
        {lists.map((list) => (
          <SettingRow key={list.slug} label={list.title} description={list.why} layout="under-on-phone">
            {/* Every value shows, wrapping: the point of the row is the whole set, so no "+N". */}
            <ul aria-label={list.title} className="flex flex-wrap gap-chips">
              {list.values.map((entry) => (
                <li key={entry.value} className="flex max-w-full">
                  <OptionBadge name={entry.label} hex={undefined} />
                </li>
              ))}
            </ul>
          </SettingRow>
        ))}
      </RowGroup>
    </PageSection>
  );
}
