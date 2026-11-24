import { copy, type Notification, notificationOpens, notificationWhen, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, MailIcon, MailOpenIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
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

const press = "grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns self-stretch py-inbox-row-y px-picker-item-x text-left outline-none";

export function NotificationRow({ notification, today, touch, onOpen, onToggleRead, onDismiss }: NotificationRowProps) {
  const text = notificationWords(notification, { today });
  if (!text) return null;
  const opens = notificationOpens(notification);
  const Icon = notificationIcon(notification);
  const unread = !notification.read;
  const asked = notification.kind === "planned" && notification.facts.passed;
  const wraps = touch && notification.kind === "digest";
  const size = touch ? "icon" : "icon-sm";
  const quiet = unread ? "text-on-tint-muted" : "text-faint";
  const kindTone = unread ? "text-on-tint-muted" : "text-muted-foreground";
  const when = (
    <span data-slot="notification-when" className={cn("shrink-0 text-caption", touch ? cn("whitespace-pre", kindTone) : cn("text-end", quiet))}>
      {touch && copy.common.separator}
      {notificationWhen(notification, { today })}
    </span>
  );
  const body: ReactNode = (
    <>
      <span aria-hidden className="flex size-avatar items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-icon">
        <Icon />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-baseline gap-buttons">
          <span data-slot="notification-title" className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title text-foreground" : "text-body text-muted-foreground")}>
            {text.title}
          </span>
          {!touch && when}
        </span>
        <span
          data-slot="notification-detail"
          className={cn("min-h-(--text-caption--line-height) text-caption", wraps ? "wrap-break-word" : "truncate", unread ? "text-on-tint-muted" : "text-muted-foreground")}
        >
          {text.detail}
        </span>
        <span className="flex min-w-0">
          <span data-slot="notification-kind" className={cn("min-w-0 truncate text-caption", kindTone)}>
            {text.kind}
          </span>
          {touch && when}
        </span>
      </span>
      {unread && <span className="sr-only">{words.unread}</span>}
    </>
  );
  return (
    <li
      data-slot="notification-row"
      data-key={notification.key}
      data-row
      data-unread={unread || undefined}
      className="relative flex min-w-0 items-center border-b px-(--bleed) transition-colors data-unread:bg-primary-tint not-data-unread:hover:bg-muted not-data-unread:has-[>:first-child:focus-visible]:bg-muted"
    >
      {opens ? (
        <Link to={opens.to} onClick={() => onOpen(notification)} className={press}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={() => onOpen(notification)} className={press}>
          {body}
        </button>
      )}
      <span data-slot="notification-controls" className="flex shrink-0 items-center row-idle:unseen">
        <IconButton label={unread ? words.markRead : words.markUnread} icon={unread ? MailOpenIcon : MailIcon} size={size} onClick={() => onToggleRead(notification)} />
        <IconButton label={asked ? words.itHappened : words.dismiss} icon={asked ? CheckIcon : XIcon} size={size} onClick={() => onDismiss(notification)} />
      </span>
    </li>
  );
}
