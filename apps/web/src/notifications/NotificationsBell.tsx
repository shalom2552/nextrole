import { copy, type NotificationList, type NotificationRef, pushInboxParam, pushInboxValue, sameNotification } from "@nextrole/shared";
import { BellIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTakeRequest } from "@/lib/shared-value";
import { Cue, IconButton } from "../components/IconButton";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useNotifications } from "./api";
import { NotificationsFooter, NotificationsPanel } from "./NotificationsPanel";
import { inboxRequest } from "./open";
import { reconcileDeviceNotifications } from "./push";
import { stripPushInboxParam } from "./push-shared";

const words = copy.app.notifications;

function useUnreadAnnouncement(list: NotificationList | undefined) {
  const [said, setSaid] = useState("");
  const seen = useRef<NotificationRef[] | null>(null);
  useEffect(() => {
    if (!list) return;
    const known = seen.current;
    const isNew = (notification: NotificationRef) => !known?.some((seenOne) => sameNotification(seenOne, notification));
    const arrived = known !== null && list.notifications.some((notification) => !notification.read && isNew(notification));
    seen.current = [...(known ?? []), ...list.notifications.filter(isNew).map(({ key, cause }) => ({ key, cause }))];
    setSaid(arrived ? words.named(list.unread) : "");
  }, [list]);
  return said;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  useTakeRequest(inboxRequest, () => setOpen(true));
  const query = useNotifications();
  const unread = query.data?.unread ?? 0;
  const said = useUnreadAnnouncement(query.data);

  useEffect(() => {
    const { openInbox, clean } = stripPushInboxParam(new URL(window.location.href), pushInboxParam, pushInboxValue);
    if (!openInbox) return;
    window.history.replaceState(null, "", clean);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!query.data) return;
    const unreadKeys = new Set(query.data.notifications.filter((notification) => !notification.read).map((notification) => notification.key));
    const listComplete = query.data.total <= query.data.notifications.length;
    void reconcileDeviceNotifications(unreadKeys, query.data.unread, listComplete);
  }, [query.data]);

  const close = () => setOpen(false);
  const trigger = (
    <IconButton label={words.named(unread)} tooltip={words.title} icon={BellIcon} variant="outline" size="icon" className="relative" badge={unread > 0 && <Cue slot="notifications-cue" />} />
  );
  return (
    <>
      <PickerSurface
        open={open}
        onOpenChange={setOpen}
        title={words.title}
        slot="notifications"
        align="end"
        hold
        className="w-inbox min-h-[min(max(var(--held-height,0px),var(--spacing-inbox-min)),var(--menu-room,var(--radix-popover-content-available-height)),var(--spacing-inbox-height))] [--spacing-menu-cap:var(--spacing-inbox-height)]"
        trigger={trigger}
        footer={(inSheet) => <NotificationsFooter query={query} touch={inSheet} close={close} />}
      >
        {(inSheet) => <NotificationsPanel query={query} touch={inSheet} close={close} />}
      </PickerSurface>
      <span aria-live="polite" data-slot="notifications-said" className="sr-only">
        {said}
      </span>
    </>
  );
}
