import { copy, type Notification, notificationOpens, notificationWhen, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { notificationIcon } from "./look";

interface NotificationRowProps {
  notification: Notification;
  today: string;
  onOpen: (notification: Notification) => void;
}

export function NotificationRow({ notification, today, onOpen }: NotificationRowProps) {
  const words = notificationWords(notification, { today });
  const opens = notificationOpens(notification);
  if (!words || !opens) return null;
  const Icon = notificationIcon(notification);
  const unread = !notification.read;
  return (
    <li data-slot="notification-row">
      <Link
        to={opens.to}
        onClick={() => onOpen(notification)}
        data-unread={unread || undefined}
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-option-columns rounded-item px-picker-item-x py-linked-row-y outline-none hover:bg-muted focus-visible:bg-muted data-unread:bg-primary-tint data-unread:hover:bg-muted"
      >
        <span aria-hidden className="flex size-avatar items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-icon">
          <Icon />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-baseline gap-buttons">
            <span className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title" : "text-body")}>{words.title}</span>
            <span className="shrink-0 text-caption text-faint">{notificationWhen(notification, { today })}</span>
          </span>
          {words.detail && <span className="truncate text-caption text-muted-foreground">{words.detail}</span>}
          <span className="truncate text-caption text-faint">{words.kind}</span>
        </span>
        <span className="flex h-(--text-row-title--line-height) w-cue items-center">
          {unread && (
            <>
              <span aria-hidden className="size-cue rounded-chip bg-primary-ink" />
              <span className="sr-only">{copy.app.notifications.unread}</span>
            </>
          )}
        </span>
      </Link>
    </li>
  );
}
