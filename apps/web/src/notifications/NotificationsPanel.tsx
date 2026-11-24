import { copy, type Notification, type NotificationList, type NotificationRef, notificationOpens, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { BellIcon, CheckCheckIcon, ListXIcon, SettingsIcon } from "lucide-react";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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

function useHeldHeight(region: RefObject<HTMLElement | null>, holds: boolean) {
  const floor = useRef(0);
  useLayoutEffect(() => {
    const surface = region.current?.closest<HTMLElement>('[data-slot="notifications"]');
    if (!holds || !surface) return;
    floor.current = Math.max(floor.current, surface.offsetHeight);
    surface.style.setProperty("--inbox-held", `${floor.current}px`);
  });
}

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
  const regionRef = useRef<HTMLDivElement>(null);
  const markingAll = useRef(false);
  const dismissingAll = useRef(false);
  const noneUnread = !list || list.unread === 0;
  const none = !list || list.total === 0;
  useHeldHeight(regionRef, !touch);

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
        if (data.list.notifications.some((listed) => listed.key === notification.key)) return stay();
        if (said) showUndoToast(said, () => restore(notification));
      })
      .catch(stay);
  };
  const restore = (notification: Notification) => {
    const before = query.data?.total ?? 0;
    state
      .mutateAsync({ items: [notification], dismissed: false })
      .then(({ data }) => {
        if (!lists(data.list, notification) && data.list.total <= before) return showMessageToast(copy.app.undo.error);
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
  const dismissAll = (pressed: HTMLElement) => {
    if (none || dismissingAll.current) return;
    dismissingAll.current = true;
    void state
      .mutateAsync({ all: true, dismissed: true })
      .then(({ data }) => {
        if (data.marked.length > 0) showUndoToast(words.dismissedAll(data.marked.length), () => restoreAll(data.marked, pressed));
      })
      .catch(() => {})
      .finally(() => {
        dismissingAll.current = false;
      });
  };
  const restoreAll = (marked: NotificationRef[], pressed: HTMLElement) => {
    state
      .mutateAsync({ items: marked, dismissed: false })
      .then(({ data }) => {
        if (data.marked.length === 0) return showMessageToast(copy.app.undo.error);
        refocusIfLost(pressed);
      })
      .catch(() => {});
  };

  return (
    <>
      <SubViewHeader
        title={words.title}
        action={
          <div ref={tabsRef} className="contents">
            <SegmentedControl<Tab>
              label={words.show}
              options={[
                { value: "all", label: words.all(list?.total) },
                { value: "unread", label: words.unreadTab(list?.unread) },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
        }
      />
      <div ref={regionRef} className="flex min-h-0 flex-1 flex-col">
        <Loaded query={shownQuery} title={words.loadError} loading={<Loading touch={touch} />}>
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
      <div className="flex shrink-0 items-center">
        <button type="button" aria-disabled={noneUnread || undefined} onClick={markAllRead} className={cn(pickerRow(touch), footerAction)}>
          <CheckCheckIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
          <span className="min-w-0 truncate">{words.markAllRead}</span>
        </button>
        <button type="button" aria-disabled={none || undefined} onClick={(event) => dismissAll(event.currentTarget)} className={cn(pickerRow(touch), footerAction)}>
          <ListXIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
          <span className="min-w-0 truncate">{words.dismissAll}</span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Link to={remindersPath} onClick={close} aria-label={words.reminderSettings} className={cn(pickerRow(touch), "ms-auto w-auto justify-center", touch && "min-w-button-hit")}>
              <SettingsIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
            </Link>
          </TooltipTrigger>
          <TooltipContent>{words.reminderSettings}</TooltipContent>
        </Tooltip>
      </div>
    </>
  );
}

const listBleed = "[--bleed:var(--picker-x,var(--spacing-menu-pad))] -mx-(--bleed) -mt-menu-pad";

const footerAction = "w-auto min-w-0 aria-disabled:cursor-default aria-disabled:opacity-disabled aria-disabled:hover:bg-transparent";

const loadingRows = ["first", "second", "third", "fourth", "fifth", "sixth"];

function Loading({ touch }: { touch: boolean }) {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className={cn("flex flex-col", listBleed, !touch && "min-h-0 grow basis-0 overflow-hidden")}>
      {loadingRows.map((row) => (
        <div
          key={row}
          className={cn(
            "grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns border-b px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-inbox-row-y",
            touch && "min-h-inbox-row-stacked content-center",
          )}
        >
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
