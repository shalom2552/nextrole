import { copy, type Notification, type NotificationList, type NotificationRef, notificationOpens, notificationWords, sameNotification } from "@nextrole/shared";
import { useVirtualizer } from "@tanstack/react-virtual";
import { BellIcon, CheckCheckIcon, ListXIcon, type LucideIcon, SettingsIcon } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { EmptyState } from "../components/EmptyState";
import { useFocusHandoff } from "../components/focus-handoff";
import { IconButton } from "../components/IconButton";
import { spacers, useFocusKeptWindow } from "../components/list-window";
import { Loaded } from "../components/LoadError";
import { SkeletonLines } from "../components/SkeletonLines";
import { bleedVar, MenuScroller, PickerAction, pickerNote } from "../components/picker/PickerMenu";
import { SegmentedControl } from "../components/SegmentedControl";
import { useToday } from "../hooks/use-today";
import { SubViewHeader } from "../lists/SubViews";
import { settingsSections } from "../settings/layout";
import { settingsSectionPath } from "../settings/paths";
import { useDueDones } from "../entities/parts";
import { useWaitingFollowUp } from "../interactions/api";
import { refocusIfLost, showErrorToast, showMessageToast, showUndoToast } from "../undo/undo";
import { useNotificationState, useUnreadNotifications } from "./api";
import { NotificationRow } from "./NotificationRow";

type Tab = "all" | "unread";

const words = copy.app.notifications;

const followUpDone = copy.dashboard.kinds.followUpsDue.done;

interface TabLook {
  label: string;
  count: (list: NotificationList) => number;
  empty: { title: string; description: string };
  icon: LucideIcon;
  unreadOnly: boolean;
}

const tabs: Record<Tab, TabLook> = {
  all: { label: words.all, count: (list) => list.total, empty: words.empty, icon: BellIcon, unreadOnly: false },
  unread: { label: words.unread, count: (list) => list.unread, empty: words.emptyUnread, icon: CheckCheckIcon, unreadOnly: true },
};

const settingsPath = settingsSectionPath(settingsSections.notifications);

const rowOf = (key: string) => `[data-slot=notification-row][data-key="${CSS.escape(key)}"]`;

const rowPress = (key: string) => `${rowOf(key)} > :first-child`;

type NotificationState = ReturnType<typeof useNotificationState>;

type UndoFlags = { dismissed: false; read?: never } | { read: false; dismissed?: never };

function undoMarked(state: NotificationState, marked: readonly NotificationRef[], undo: UndoFlags, partial: (n: number) => string, refocus: () => Element | null | undefined) {
  state
    .mutateAsync({ items: marked, undo: true, ...undo })
    .then(({ data }) => {
      const restored = (ref: NotificationRef) =>
        data.marked.some((done) => sameNotification(done, ref)) || data.list.notifications.some((listed) => sameNotification(listed, ref) && (undo.read === false ? !listed.read : true));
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
  const filled = useDeferredValue(true, false);
  const today = useToday();
  const state = useNotificationState();
  const dueDones = useDueDones();
  const { mutateAsync: setFollowUp } = useWaitingFollowUp("followUpDue");
  const unreadQuery = useUnreadNotifications();
  const list = query.data;
  const shownQuery = tabs[tab].unreadOnly ? unreadQuery : query;
  const shown = shownQuery.data?.notifications ?? [];
  const rowsRef = useRef<HTMLUListElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const keys = useMemo(() => shown.map((notification) => notification.key), [shown]);
  const { options, onFocus } = useFocusKeptWindow<Element>({
    keys,
    sizes: learnedSizes,
    sizeKey: (index) => `${touch}:${shown[index]?.kind === "digest"}`,
    firstGuess: () => (touch ? firstGuess.touch : firstGuess.pointer),
  });
  const virtualizer = useVirtualizer({ ...options, getScrollElement: (): Element | null => rowsRef.current?.parentElement ?? null });
  const { drawn, before, after } = spacers(virtualizer);
  const handoff = useFocusHandoff({
    keys,
    itemOf: (key) => rowsRef.current?.querySelector(rowOf(key)),
    targetIn: (row, action) => (action && row.querySelector<HTMLElement>(`[data-row-action="${action}"]`)) || row.querySelector<HTMLElement>(":scope > :first-child"),
    fallback: () => tabsRef.current?.querySelector<HTMLElement>("[data-state=checked]"),
  });

  const focusNextOnLeave = (notification: Notification, action?: string) => handoff.hand(notification.key, action);
  const cancelLeave = handoff.cancel;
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

  const run = (notification: Notification, write: () => Promise<unknown>, error: string) => {
    focusNextOnLeave(notification, "done");
    write().catch((caught: unknown) => {
      cancelLeave();
      showErrorToast(caught, error);
    });
  };

  const done = (notification: Notification) => {
    const { record } = notification;
    if (!record) return;
    if (notification.kind === "followUpDue") return run(notification, () => setFollowUp({ row: { record, records: [record] }, followUp: null }), followUpDone.error);
    if (notification.kind !== "reminderDue") return;
    const { title, ...reminder } = notification.facts;
    const dueDone = dueDones.get(record.type);
    if (!dueDone) return;
    run(notification, () => dueDone.run({ id: record.id, title, reminder: { ...reminder, at: notification.cause } }), dueDone.error);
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
                { value: "all", label: tabs.all.label, count: list?.total },
                { value: "unread", label: tabs.unread.label, count: list?.unread },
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
            if (!filled && keys.length > loadingRows.length) return <Loading touch={touch} rows={keys} />;
            return (
              <MenuScroller className={listBleed}>
                <ul ref={rowsRef} className="flex flex-col [overflow-anchor:none]" onFocus={onFocus}>
                  {before > 0 && <li aria-hidden style={{ height: before }} />}
                  {drawn.map(({ index }) => {
                    const notification = shown[index];
                    if (!notification) return null;
                    return (
                      <NotificationRow
                        key={notification.key}
                        notification={notification}
                        index={index}
                        measure={virtualizer.measureElement}
                        today={today}
                        touch={touch}
                        onOpen={open}
                        onToggleRead={toggleRead}
                        onDismiss={dismiss}
                        onDone={done}
                      />
                    );
                  })}
                  {after > 0 && <li aria-hidden style={{ height: after }} />}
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

  const actOnAll =
    (change: { read: true; dismissed?: never } | { dismissed: true; read?: never }, said: (n: number) => string, undo: UndoFlags, partial: (n: number) => string) => (pressed: HTMLElement) =>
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
      <IconButton
        label={words.notificationSettings}
        icon={SettingsIcon}
        to={settingsPath}
        onClick={close}
        size={touch ? "icon" : "icon-sm"}
        className={cn("ms-auto me-(--notification-end)", touch && "size-button-hit")}
      />
    </div>
  );
}

const iconOnly =
  "@max-inbox-labels/inbox-footer:shrink-0 @max-inbox-labels/inbox-footer:justify-center @max-inbox-labels/inbox-footer:px-0 @max-inbox-labels/inbox-footer:text-muted-foreground @max-inbox-labels/inbox-footer:first:ms-(--notification-end) @max-inbox-labels/inbox-footer:[&>span]:sr-only @max-inbox-labels/inbox-footer:[&>svg]:opacity-100";

const iconOnlyTouch = "@max-inbox-labels/inbox-footer:size-button-hit @max-inbox-labels/inbox-footer:[&>svg]:size-control-icon";

const iconOnlyPointer = "@max-inbox-labels/inbox-footer:size-control-sm @max-inbox-labels/inbox-footer:min-h-control-sm";

const listBleed = cn(bleedVar, "-mx-(--bleed) -mt-menu-pad");

const learnedSizes = new Map<string, number>();

const firstGuess = { pointer: 96, touch: 95 };

const loadingRows = ["first", "second", "third", "fourth", "fifth", "sixth"];

function Loading({ touch, rows = loadingRows }: { touch: boolean; rows?: readonly string[] }) {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className={cn("flex flex-col", listBleed, !touch && "min-h-0 overflow-hidden", !touch && rows === loadingRows && "grow basis-0")}>
      {rows.map((row) => (
        <div key={row} className="flex shrink-0 flex-col gap-y-chips row-rule rule-start-inbox px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-inbox-row-y">
          <SkeletonLines />
          <div className="flex h-control-sm items-center">
            <Skeleton className="h-inbox-skeleton-detail w-loading-short" />
          </div>
        </div>
      ))}
    </div>
  );
}
