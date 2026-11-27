import { copy, interactionType, momentWords } from "@nextrole/shared";
import { bothLoaded } from "../../api/query-client";
import { Loaded } from "../../components/LoadError";
import { entityIcon } from "../../entities/look";
import { useBelow } from "../../hooks/use-below";
import { useToday } from "../../hooks/use-today";
import { useRecentInteractions } from "../../interactions/api";
import { InteractionRow, mediumList } from "../../interactions/InteractionRow";
import { useListDefinition, useOptionList } from "../../option-lists/api";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { WidgetList } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.recentInteractions;

const recordId = (record: { id: string }) => record.id;

export default defineWidgetKind({
  slug: "recentInteractions",
  icon: entityIcon(interactionType),
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: function RecentInteractions({ options: { show } }) {
    const recent = useRecentInteractions();
    const media = useOptionList(useListDefinition(mediumList));
    const phone = useBelow("md");
    const today = useToday();
    return (
      <Loaded query={bothLoaded(recent, media)} title={words.loadError} inline className="p-card" loading={<WidgetLoading />}>
        {({ interactions }) => (
          <WidgetList items={interactions} rowKey={recordId} show={show} empty={words.empty} adds={interactionType} more={null}>
            {(record) => <InteractionRow key={record.id} record={record} options={media.data} phone={phone} date={momentWords(String(record.values.occurredAt), today)} />}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});
