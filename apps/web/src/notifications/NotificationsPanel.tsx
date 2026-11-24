import { copy, type Notification, type NotificationList } from "@nextrole/shared";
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
import { showUndoToast } from "../undo/undo";
import { useNotificationState } from "./api";
import { NotificationRow } from "./NotificationRow";

type Tab = "all" | "unread";

const words = copy.app.notifications;

const remindersPath = settingsSectionPath(settingsLayout.find((section) => section.id === "reminders") ?? settingsLayout[0]);

interface NotificationsPanelProps {
  query: LoadingQuery<NotificationList>;
  touch: boolean;
  close: () => void;
}

export function NotificationsPanel({ query, touch, close }: NotificationsPanelProps) {
  const [tab, setTab] = useState<Tab>("all");
  const today = useToday();
  const state = useNotificationState();
  const list = query.data;
  const rowsRef = useRef<HTMLUListElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const leaving = useRef<{ key: string; index: number } | null>(null);
  const shown = list ? (tab === "all" ? list.notifications : list.notifications.filter((notification) => !notification.read)) : [];

  useLayoutEffect(() => {
    const left = leaving.current;
    if (!left || shown.some((notification) => notification.key === left.key)) return;
    leaving.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const links = rowsRef.current?.querySelectorAll<HTMLElement>("[data-slot=notification-row] > a");
    const next = links?.[Math.min(left.index, links.length - 1)];
    (next ?? tabsRef.current?.querySelector<HTMLElement>("[data-state=checked]"))?.focus();
  });

  const leave = (notification: Notification) => {
    leaving.current = { key: notification.key, index: shown.indexOf(notification) };
  };
  const stay = () => {
    leaving.current = null;
  };
  const open = (notification: Notification) => {
    if (!notification.read) state.mutate({ items: [notification], read: true });
    close();
  };
  const toggleRead = (notification: Notification) => {
    if (tab === "unread") leave(notification);
    state.mutateAsync({ items: [notification], read: !notification.read }).catch(stay);
  };
  const dismiss = (notification: Notification) => {
    leave(notification);
    state
      .mutateAsync({ items: [notification], dismissed: true })
      .then(() => showUndoToast(words.dismissed, () => restore(notification)))
      .catch(stay);
  };
  const restore = (notification: Notification) => {
    state
      .mutateAsync({ items: [notification], dismissed: false })
      .then(() => {
        const active = document.activeElement;
        if (active && active !== document.body && !active.closest("[data-sonner-toaster]")) return;
        rowsRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(notification.key)}"] > a`)?.focus();
      })
      .catch(() => {});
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
        <Loaded query={query} title={words.loadError} loading={<Loading />}>
          {(loaded) => {
            const rows = shown;
            const total = tab === "all" ? loaded.total : loaded.unread;
            if (total === 0) {
              const empty = tab === "all" ? words.empty : words.emptyUnread;
              return <EmptyState icon={tab === "all" ? BellIcon : CheckCheckIcon} title={empty.title} description={empty.description} />;
            }
            return (
              <MenuScroller>
                <ul ref={rowsRef} className="flex flex-col gap-rows">
                  {rows.map((notification) => (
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
                {total > rows.length && <p className="shrink-0 px-picker-item-x py-picker-x text-menu-note text-faint">{words.more(rows.length, total)}</p>}
              </MenuScroller>
            );
          }}
        </Loaded>
      </div>
      <MenuRule />
      <div className="flex shrink-0 justify-between">
        <button type="button" disabled={!list || list.unread === 0} onClick={() => state.mutate({ all: true, read: true })} className={cn(pickerRow(touch), "w-auto disabled:pointer-events-none disabled:opacity-disabled")}>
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

const loadingRows = ["first", "second", "third"];

function Loading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col gap-rows px-picker-item-x py-linked-row-y">
      {loadingRows.map((row) => (
        <Skeleton key={row} className="h-loading-row w-full" />
      ))}
    </div>
  );
}
