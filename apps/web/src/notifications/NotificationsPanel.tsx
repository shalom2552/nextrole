import { copy, type Notification, type NotificationList } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { BellIcon, CheckCheckIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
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
import { useMarkRead } from "./api";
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
  const markRead = useMarkRead();
  const list = query.data;
  const open = (notification: Notification) => {
    if (!notification.read) markRead.mutate([notification]);
    close();
  };

  return (
    <>
      <SubViewHeader
        title={words.title}
        action={
          list && (
            <SegmentedControl<Tab>
              label={words.show}
              options={[
                { value: "all", label: words.all(list.total) },
                { value: "unread", label: words.unreadTab(list.unread) },
              ]}
              value={tab}
              onChange={setTab}
            />
          )
        }
      />
      <div className="flex min-h-0 flex-1 flex-col">
        <Loaded query={query} title={words.loadError} loading={<Loading />}>
          {(loaded) => {
            const rows = tab === "all" ? loaded.notifications : loaded.notifications.filter((notification) => !notification.read);
            const total = tab === "all" ? loaded.total : loaded.unread;
            if (total === 0) {
              const empty = tab === "all" ? words.empty : words.emptyUnread;
              return <EmptyState icon={tab === "all" ? BellIcon : CheckCheckIcon} title={empty.title} description={empty.description} />;
            }
            return (
              <MenuScroller>
                <ul className="flex flex-col gap-rows">
                  {rows.map((notification) => (
                    <NotificationRow key={notification.key} notification={notification} today={today} onOpen={open} />
                  ))}
                </ul>
                {total > rows.length && <p className="shrink-0 px-picker-item-x py-picker-x text-menu-note text-faint">{words.more(rows.length, total)}</p>}
              </MenuScroller>
            );
          }}
        </Loaded>
      </div>
      <MenuRule />
      <Link to={remindersPath} onClick={close} className={cn(pickerRow(touch), "shrink-0")}>
        <SettingsIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
        <span className="min-w-0 truncate">{words.reminderSettings}</span>
      </Link>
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
