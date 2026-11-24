import { copy, type Notification, type NotificationList, notificationOpens, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { BellIcon, CheckCheckIcon, SettingsIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { EmptyState } from "../components/EmptyState";
import { Loaded } from "../components/LoadError";
import { MenuRule, MenuScroller, pickerRow } from "../components/picker/PickerMenu";
import { SegmentedControl } from "../components/SegmentedControl";
import { useToday } from "../hooks/use-today";
import { SubViewHeader } from "../lists/SubViews";
import { settingsLayout } from "../settings/layout";
import { settingsSectionPath } from "../settings/SettingsPage";
import { refocusIfLost, showMessageToast, showUndoToast } from "../undo/undo";
import { useNotificationState, useUnreadNotifications } from "./api";
import { NotificationRow } from "./NotificationRow";

type Tab = "all" | "unread";

const words = copy.app.notifications;

const remindersPath = settingsSectionPath(settingsLayout.find((section) => section.id === "reminders") ?? settingsLayout[0]);

const rowPress = (key: string) => `[data-key="${CSS.escape(key)}"] > :first-child`;

const lists = (list: NotificationList, { key, cause }: Notification) => list.notifications.some((listed) => listed.key === key && listed.cause === cause);

interface NotificationsPanelProps {
  query: LoadingQuery<NotificationList>;
  touch: boolean;
  close: () => void;
}

export function NotificationsPanel({ query, touch, close }: NotificationsPanelProps) {
  const [tab, setTab] = useState<Tab>("all");
  const today = useToday();
  const state = useNotificationState();
  const unreadQuery = useUnreadNotifications();
  const list = query.data;
  const shownQuery = tab === "all" ? query : unreadQuery;
  const shown = shownQuery.data?.notifications ?? [];
  const rowsRef = useRef<HTMLUListElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const leaving = useRef<{ key: string; index: number } | null>(null);
  const markingAll = useRef(false);
  const noneUnread = !list || list.unread === 0;

  useLayoutEffect(() => {
    const left = leaving.current;
    if (!left || shown.some((notification) => notification.key === left.key)) return;
    leaving.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const presses = rowsRef.current?.querySelectorAll<HTMLElement>("[data-slot=notification-row] > :first-child");
    const next = presses?.[Math.min(left.index, presses.length - 1)];
    (next ?? tabsRef.current?.querySelector<HTMLElement>("[data-state=checked]"))?.focus();
  });

  const leave = (notification: Notification) => {
    leaving.current = { key: notification.key, index: shown.indexOf(notification) };
  };
  const stay = () => {
    leaving.current = null;
  };
  const open = (notification: Notification) => {
    const opens = notificationOpens(notification) !== null;
    if (!notification.read) {
      if (!opens && tab === "unread") leave(notification);
      state.mutateAsync({ items: [notification], read: true }).catch(stay);
    }
    if (opens) close();
  };
  const toggleRead = (notification: Notification) => {
    if (tab === "unread") leave(notification);
    state.mutateAsync({ items: [notification], read: !notification.read }).catch(stay);
  };
  const dismiss = (notification: Notification) => {
    const said = notificationWords(notification, { today })?.dismissed;
    leave(notification);
    state
      .mutateAsync({ items: [notification], dismissed: true })
      .then(({ data }) => {
        if (data.notifications.some((listed) => listed.key === notification.key)) return stay();
        if (said) showUndoToast(said, () => restore(notification));
      })
      .catch(stay);
  };
  const restore = (notification: Notification) => {
    const before = query.data?.total ?? 0;
    state
      .mutateAsync({ items: [notification], dismissed: false })
      .then(({ data }) => {
        if (!lists(data, notification) && data.total <= before) return showMessageToast(copy.app.undo.error);
        refocusIfLost(rowsRef.current?.querySelector(rowPress(notification.key)));
      })
      .catch(() => {});
  };
  const markAllRead = () => {
    if (noneUnread || markingAll.current) return;
    markingAll.current = true;
    void state
      .mutateAsync({ all: true, read: true })
      .catch(() => {})
      .finally(() => {
        markingAll.current = false;
      });
  };

  return (
    <>
      <SubViewHeader
        title={words.title}
        action={
          list && (
            <div ref={tabsRef} className="contents">
              <SegmentedControl<Tab>
                label={words.show}
                options={[
                  { value: "all", label: words.all(list.total) },
                  { value: "unread", label: words.unreadTab(list.unread) },
                ]}
                value={tab}
                onChange={setTab}
              />
            </div>
          )
        }
      />
      <div className="flex min-h-0 flex-1 flex-col">
        <Loaded query={shownQuery} title={words.loadError} loading={<Loading />}>
          {(loaded) => {
            const total = tab === "all" ? loaded.total : loaded.unread;
            if (total === 0) {
              const empty = tab === "all" ? words.empty : words.emptyUnread;
              return <EmptyState icon={tab === "all" ? BellIcon : CheckCheckIcon} title={empty.title} description={empty.description} />;
            }
            return (
              <MenuScroller className={listBleed}>
                <ul ref={rowsRef} className="flex flex-col">
                  {shown.map((notification) => (
                    <NotificationRow
                      key={notification.key}
                      notification={notification}
                      today={today}
                      touch={touch}
                      onOpen={open}
                      onToggleRead={toggleRead}
                      onDismiss={dismiss}
                    />
                  ))}
                </ul>
                {total > shown.length && <p className="shrink-0 px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-picker-x text-menu-note text-faint">{words.more(shown.length, total)}</p>}
              </MenuScroller>
            );
          }}
        </Loaded>
      </div>
      <MenuRule />
      <div className="flex shrink-0 justify-between">
        <button type="button" aria-disabled={noneUnread || undefined} onClick={markAllRead} className={cn(pickerRow(touch), "w-auto aria-disabled:cursor-default aria-disabled:opacity-disabled aria-disabled:hover:bg-transparent")}>
          <CheckCheckIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
          <span className="min-w-0 truncate">{words.markAllRead}</span>
        </button>
        <Link to={remindersPath} onClick={close} className={cn(pickerRow(touch), "w-auto")}>
          <SettingsIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
          <span className="min-w-0 truncate">{words.reminderSettings}</span>
        </Link>
      </div>
    </>
  );
}

const listBleed = "[--bleed:var(--picker-x,var(--spacing-menu-pad))] -mx-(--bleed) -mt-menu-pad";

const loadingRows = ["first", "second", "third", "fourth", "fifth", "sixth"];

function Loading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className={cn("flex flex-col", listBleed)}>
      {loadingRows.map((row) => (
        <div key={row} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns border-b px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-inbox-row-y">
          <Skeleton className="size-avatar rounded-full" />
          <div className="flex flex-col">
            <div className="flex h-(--text-row-title--line-height) items-center">
              <Skeleton className="h-inbox-skeleton-title w-loading-name max-w-full" />
            </div>
            <div className="flex h-(--text-caption--line-height) items-center">
              <Skeleton className="h-inbox-skeleton-detail w-full" />
            </div>
            <div className="flex h-(--text-caption--line-height) items-center">
              <Skeleton className="h-inbox-skeleton-detail w-loading-short" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
