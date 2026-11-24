import { copy, type Notification, notificationOpens, notificationWhen, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { notificationIcon } from "./look";

const words = copy.app.notifications;

interface NotificationRowProps {
  notification: Notification;
  today: string;
  touch: boolean;
  onOpen: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  onDismiss: (notification: Notification) => void;
}

export function NotificationRow({ notification, today, touch, onOpen, onToggleRead, onDismiss }: NotificationRowProps) {
  const text = notificationWords(notification, { today });
  const opens = notificationOpens(notification);
  if (!text || !opens) return null;
  const Icon = notificationIcon(notification);
  const unread = !notification.read;
  const size = touch ? "icon" : "icon-sm";
  const when = <span className="shrink-0 text-caption text-faint">{notificationWhen(notification, { today })}</span>;
  return (
    <li
      data-slot="notification-row"
      data-key={notification.key}
      data-row
      data-unread={unread || undefined}
      className="relative flex min-w-0 items-center rounded-item transition-colors hover:bg-muted has-[>a:focus-visible]:bg-muted data-unread:bg-primary-tint data-unread:hover:bg-muted data-unread:has-[>a:focus-visible]:bg-muted"
    >
      <Link
        to={opens.to}
        onClick={() => onOpen(notification)}
        className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns self-stretch rounded-item py-linked-row-y px-picker-item-x outline-none"
      >
        <span aria-hidden className="flex size-avatar items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-icon">
          <Icon />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-baseline gap-buttons">
            <span className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title" : "text-body")}>{text.title}</span>
            <span data-slot="notification-when" className="flex shrink-0 items-center gap-buttons">
              {!touch && when}
              <span aria-hidden className={cn("size-cue rounded-chip", unread && "bg-primary-ink")} />
            </span>
          </span>
          {text.detail && <span className="truncate text-caption text-muted-foreground">{text.detail}</span>}
          <span className="flex min-w-0 items-baseline gap-buttons">
            <span className="min-w-0 flex-1 truncate text-caption text-faint">{text.kind}</span>
            {touch && when}
          </span>
        </span>
        {unread && <span className="sr-only">{words.unread}</span>}
      </Link>
      <span data-slot="notification-controls" className="flex shrink-0 items-center pe-buttons row-idle:unseen">
        <IconButton
          label={unread ? words.markRead : words.markUnread}
          icon={CheckIcon}
          size={size}
          onClick={() => onToggleRead(notification)}
        />
        <IconButton label={words.dismiss} icon={XIcon} size={size} onClick={() => onDismiss(notification)} />
      </span>
    </li>
  );
}
