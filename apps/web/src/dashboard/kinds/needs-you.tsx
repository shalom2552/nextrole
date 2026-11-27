import { copy, entityTypeOf, type Notification, type NotificationKindSlug, notificationKinds, notificationWhen, notificationWords } from "@nextrole/shared";
import { ListTodoIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "../../components/EmptyState";
import { Loaded } from "../../components/LoadError";
import { useToday } from "../../hooks/use-today";
import { LinkedRecordRow } from "../../links/LinkedRecordRow";
import { useBellNotifications } from "../../notifications/api";
import { defineWidgetKind } from "../kind";

const words = copy.dashboard.kinds.needsYou;

type Shown = "all" | Exclude<NotificationKindSlug, "digest">;

const types: Readonly<Record<Shown, string>> = words.types;

const summaries = new Set<string>(notificationKinds.filter((kind) => kind.summary).map((kind) => kind.slug));

const shownKind = (kinds: Shown) => (notification: Notification) => !summaries.has(notification.kind) && (kinds === "all" || notification.kind === kinds);

const loadingRows = ["first", "second", "third"];

function Loading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
      {loadingRows.map((row) => (
        <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
          <div className="flex h-(--text-row-title--line-height) items-center">
            <Skeleton className="h-inbox-skeleton-title w-loading-name max-w-full" />
          </div>
          <div className="flex h-(--text-caption--line-height) items-center">
            <Skeleton className="h-inbox-skeleton-detail w-loading-short" />
          </div>
        </div>
      ))}
    </div>
  );
}

function NeedsYouRow({ notification, today }: { notification: Notification; today: string }) {
  const text = notificationWords(notification, { today });
  const type = entityTypeOf(notification.record?.type);
  if (!text || !type || !notification.record) return null;
  return (
    <LinkedRecordRow
      type={type}
      id={notification.record.id}
      title={text.title}
      subtitle={text.detail || undefined}
      twoLines
      avatar={false}
      trailing={<span className="truncate text-caption text-muted-foreground">{notificationWhen(notification, { today })}</span>}
      inCard
    />
  );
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
    show: { label: words.show, choices: [5, 10, 20].map((value) => ({ value, label: words.shown(value) })), default: 5 },
  },
  Body: function NeedsYou({ options: { kinds, show } }) {
    const query = useBellNotifications();
    const today = useToday();
    return (
      <Loaded query={query} title={copy.app.notifications.loadError} inline className="p-card" loading={<Loading />}>
        {(list) => {
          const matching = list.notifications.filter(shownKind(kinds));
          if (matching.length === 0) {
            const empty = words.empty[kinds];
            return <EmptyState icon={ListTodoIcon} title={empty.title} description={empty.description} />;
          }
          const shown = matching.slice(0, show);
          return (
            <>
              <ul className="flex flex-col">
                {shown.map((notification) => (
                  <NeedsYouRow key={notification.key} notification={notification} today={today} />
                ))}
              </ul>
              {matching.length > shown.length && <p className="border-t px-card py-linked-row-y text-caption text-faint">{copy.app.notifications.more(shown.length, matching.length)}</p>}
            </>
          );
        }}
      </Loaded>
    );
  },
});
