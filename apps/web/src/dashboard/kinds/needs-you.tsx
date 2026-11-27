import { copy, type Notification, type NotificationKindSlug, notificationKinds, notificationWhen, notificationWords } from "@nextrole/shared";
import { ListTodoIcon } from "lucide-react";
import { Loaded } from "../../components/LoadError";
import { useToday } from "../../hooks/use-today";
import { useBellNotifications } from "../../notifications/api";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.needsYou;

type Shown = "all" | Exclude<NotificationKindSlug, "digest">;

const types: Readonly<Record<Shown, string>> = words.types;

const summaries = new Set<string>(notificationKinds.filter((kind) => kind.summary).map((kind) => kind.slug));

const shownKind = (kinds: Shown) => (notification: Notification) => !summaries.has(notification.kind) && (kinds === "all" || notification.kind === kinds);

function NeedsYouRow({ notification, today }: { notification: Notification; today: string }) {
  const text = notificationWords(notification, { today });
  if (!text || !notification.record) return null;
  return <WidgetRecordRow record={notification.record} title={text.title} detail={text.detail} when={notificationWhen(notification, { today })} />;
}

export default defineWidgetKind({
  slug: "needsYou",
  icon: ListTodoIcon,
  words,
  span: 1,
  several: true,
  options: {
    kinds: {
      label: words.type,
      choices: (Object.keys(types) as Shown[]).map((value) => ({ value, label: types[value] })),
      default: "all",
    },
    show: showOption(words.shown),
  },
  Body: function NeedsYou({ options: { kinds, show } }) {
    const query = useBellNotifications();
    const today = useToday();
    return (
      <Loaded query={query} title={copy.app.notifications.loadError} inline className="p-card" loading={<WidgetLoading />}>
        {(list) => (
          <WidgetList items={list.notifications.filter(shownKind(kinds))} show={show} empty={words.empty[kinds]} more={copy.app.notifications.more}>
            {(notification) => <NeedsYouRow key={notification.key} notification={notification} today={today} />}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});
