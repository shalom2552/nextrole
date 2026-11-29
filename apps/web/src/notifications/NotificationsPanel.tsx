import { copy, type Notification, type NotificationList, type NotificationRef, notificationOpens, notificationWords, sameNotification } from "@nextrole/shared";
import { BellIcon, CheckCheckIcon, ListXIcon, type LucideIcon, SettingsIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { EmptyState } from "../components/EmptyState";
import { IconButton } from "../components/IconButton";
import { Loaded } from "../components/LoadError";
import { MenuScroller, PickerAction, pickerNote } from "../components/picker/PickerMenu";
import { SegmentedControl } from "../components/SegmentedControl";
import { useToday } from "../hooks/use-today";
import { SubViewHeader } from "../lists/SubViews";
import { settingsSections } from "../settings/layout";
import { settingsSectionPath } from "../settings/SettingsPage";
import { useMarkDone } from "../notes/use-mark-done";
import { refocusIfLost, showErrorToast, showMessageToast, showUndoToast } from "../undo/undo";
import { useNotificationState, useUnreadNotifications } from "./api";
import { NotificationRow } from "./NotificationRow";

type Tab = "all" | "unread";

const words = copy.app.notifications;

interface TabLook {
  label: (n?: number) => string;
  count: (list: NotificationList) => number;
  empty: { title: string; description: string };
  icon: LucideIcon;
  unreadOnly: boolean;
}

const tabs: Record<Tab, TabLook> = {
  all: { label: words.all, count: (list) => list.total, empty: words.empty, icon: BellIcon, unreadOnly: false },
  unread: { label: words.unreadTab, count: (list) => list.unread, empty: words.emptyUnread, icon: CheckCheckIcon, unreadOnly: true },
};

const remindersPath = settingsSectionPath(settingsSections.reminders);

const rowPress = (key?: string) => `[data-slot=notification-row]${key === undefined ? "" : `[data-key="${CSS.escape(key)}"]`} > :first-child`;

type NotificationState = ReturnType<typeof useNotificationState>;

type UndoFlags = { dismissed: false; read?: never } | { read: false; dismissed?: never };

function undoMarked(state: NotificationState, marked: readonly NotificationRef[], undo: UndoFlags, partial: (n: number) => string, refocus: () => Element | null | undefined) {
  state
    .mutateAsync({ items: marked, undo: true, ...undo })
    .then(({ data }) => {
      const restored = (ref: NotificationRef) =>
        data.marked.some((done) => sameNotification(done, ref)) ||
        data.list.notifications.some((listed) => sameNotification(listed, ref) && (undo.read === false ? !listed.read : true));
      const missed = marked.filter((ref) => !restored(ref)).length;
      if (missed === marked.length) return showMessageToast(copy.app.undo.error);
      if (missed > 0) return showMessageToast(partial(missed));
      refocusIfLost(refocus());
    })
    .catch(() => {});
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
  const markDone = useMarkDone();
  const unreadQuery = useUnreadNotifications();
  const list = query.data;
  const shownQuery = tabs[tab].unreadOnly ? unreadQuery : query;
  const shown = shownQuery.data?.notifications ?? [];
  const rowsRef = useRef<HTMLUListElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const leaving = useRef<{ key: string; index: number } | null>(null);

  useLayoutEffect(() => {
    const left = leaving.current;
    if (!left || shown.some((notification) => notification.key === left.key)) return;
    leaving.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const presses = rowsRef.current?.querySelectorAll<HTMLElement>(rowPress());
    const next = presses?.[Math.min(left.index, presses.length - 1)];
    (next ?? tabsRef.current?.querySelector<HTMLElement>("[data-state=checked]"))?.focus();
  });

  const focusNextOnLeave = (notification: Notification) => {
    leaving.current = { key: notification.key, index: shown.indexOf(notification) };
  };
  const cancelLeave = () => {
    leaving.current = null;
  };
  const open = (notification: Notification) => {
    const opens = notificationOpens(notification) !== null;
    if (!notification.read) {
      if (!opens && tabs[tab].unreadOnly) focusNextOnLeave(notification);
      state.mutateAsync({ items: [notification], read: true }).catch(cancelLeave);
    }
    if (opens) close();
  };
  const toggleRead = (notification: Notification) => {
    if (tabs[tab].unreadOnly) focusNextOnLeave(notification);
    state.mutateAsync({ items: [notification], read: !notification.read }).catch(cancelLeave);
  };
  const dismiss = (notification: Notification) => {
    const said = notificationWords(notification, { today })?.dismissed;
    focusNextOnLeave(notification);
    state
      .mutateAsync({ items: [notification], dismissed: true })
      .then(({ data: { marked } }) => {
        if (marked.length === 0) return cancelLeave();
        if (!said) return;
        const pressOf = () => rowsRef.current?.querySelector(rowPress(notification.key));
        showUndoToast(said, () => undoMarked(state, marked, { dismissed: false }, words.notRestored, pressOf), { outsideJournal: true });
      })
      .catch(cancelLeave);
  };

  const done = (notification: Notification) => {
    if (notification.kind !== "reminderDue" || !notification.record) return;
    focusNextOnLeave(notification);
    const { title, timed, repeat } = notification.facts;
    markDone({ id: notification.record.id, title, reminder: { at: notification.at, timed }, repeat }).catch((error: unknown) => {
      cancelLeave();
      showErrorToast(error, copy.records.notes.markDone.error);
    });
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
                { value: "all", label: tabs.all.label(list?.total) },
                { value: "unread", label: tabs.unread.label(list?.unread) },
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col">
        <Loaded query={shownQuery} title={words.loadError} loading={<Loading touch={touch} />}>
          {(loaded) => {
            const total = tabs[tab].count(loaded);
            if (total === 0) {
              const { empty, icon } = tabs[tab];
              return <EmptyState icon={icon} title={empty.title} description={empty.description} />;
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
                      onDone={done}
                    />
                  ))}
                </ul>
                {total > shown.length && <p className={cn(pickerNote, "mx-(--bleed) shrink-0")}>{words.more(shown.length, total)}</p>}
              </MenuScroller>
            );
          }}
        </Loaded>
      </div>
    </>
  );
}

export function NotificationsFooter({ query, touch, close }: NotificationsPanelProps) {
  const state = useNotificationState();
  const list = query.data;
  const noneUnread = !list || list.unread === 0;
  const none = !list || list.total === 0;

  const actOnAll = (change: { read: true; dismissed?: never } | { dismissed: true; read?: never }, said: (n: number) => string, undo: UndoFlags, partial: (n: number) => string) => (pressed: HTMLElement) =>
    state
      .mutateAsync({ all: true, ...change })
      .then(({ data: { marked } }) => {
        if (marked.length === 0) return;
        showUndoToast(said(marked.length), () => undoMarked(state, marked, undo, partial, () => pressed), { outsideJournal: true });
      })
      .catch(() => {});
  const markAllRead = actOnAll({ read: true }, words.markedAllRead, { read: false }, words.notMarkedUnread);
  const dismissAll = actOnAll({ dismissed: true }, words.dismissedAll, { dismissed: false }, words.notRestored);
  const action = cn("w-auto min-w-0 shrink", iconOnly, touch ? iconOnlyTouch : iconOnlyPointer);

  return (
    <div data-slot="notifications-footer" data-stacked={touch || undefined} className="@container/inbox-footer flex min-w-0 flex-1 items-center">
      <PickerAction label={words.markAllRead} icon={CheckCheckIcon} touch={touch} disabled={noneUnread} className={action} onSelect={markAllRead} />
      <PickerAction label={words.dismissAll} icon={ListXIcon} touch={touch} disabled={none} className={action} onSelect={dismissAll} />
      <IconButton label={words.reminderSettings} icon={SettingsIcon} to={remindersPath} onClick={close} size={touch ? "icon" : "icon-sm"} className={cn("ms-auto me-(--notification-end)", touch && "size-button-hit")} />
    </div>
  );
}

const iconOnly =
  "@max-inbox-labels/inbox-footer:shrink-0 @max-inbox-labels/inbox-footer:justify-center @max-inbox-labels/inbox-footer:px-0 @max-inbox-labels/inbox-footer:text-muted-foreground @max-inbox-labels/inbox-footer:first:ms-(--notification-end) @max-inbox-labels/inbox-footer:[&>span]:sr-only @max-inbox-labels/inbox-footer:[&>svg]:opacity-100";

const iconOnlyTouch = "@max-inbox-labels/inbox-footer:size-button-hit @max-inbox-labels/inbox-footer:[&>svg]:size-control-icon";

const iconOnlyPointer = "@max-inbox-labels/inbox-footer:size-control-sm @max-inbox-labels/inbox-footer:min-h-control-sm";

const listBleed = "[--bleed:var(--picker-x,var(--spacing-menu-pad))] -mx-(--bleed) -mt-menu-pad";

const loadingRows = ["first", "second", "third", "fourth", "fifth", "sixth"];

function Loading({ touch }: { touch: boolean }) {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className={cn("flex flex-col", listBleed, !touch && "min-h-0 grow basis-0 overflow-hidden")}>
      {loadingRows.map((row) => (
        <div
          key={row}
          className={cn(
            "grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns border-b last:border-b-0 px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-inbox-row-y",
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
