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
  const hit = touch ? "size-button-hit" : undefined;
  const when = (
    <span data-slot="notification-when" className={cn("shrink-0 text-caption text-muted-foreground", touch ? "whitespace-pre" : "text-end")}>
      {touch && copy.common.separator}
      {notificationWhen(notification, { today })}
    </span>
  );
  const body: ReactNode = (
    <>
      <span aria-hidden className="relative flex size-avatar items-center justify-center rounded-full border bg-surface-2 text-muted-foreground [&_svg]:size-icon">
        <Icon />
        {unread && <span data-slot="notification-dot" className="absolute top-cue-inset right-cue-inset size-cue rounded-full bg-primary-ink" />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-baseline gap-buttons">
          <span data-slot="notification-title" className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title text-foreground" : "text-body text-muted-foreground")}>
            {text.title}
          </span>
          {!touch && when}
        </span>
        <span data-slot="notification-detail" className={cn("min-h-(--text-caption--line-height) text-caption text-muted-foreground", wraps ? "wrap-break-word" : "truncate")}>
          {text.detail}
        </span>
        <span className="flex min-w-0 text-caption text-muted-foreground">
          <span data-slot="notification-kind" className="min-w-0 truncate">
            {text.kind}
          </span>
          {touch && when}
        </span>
      </span>
      {unread && <span className="sr-only">{words.unread}</span>}
    </>
  );
  const toggle = <IconButton key="read" label={unread ? words.markRead : words.markUnread} icon={unread ? MailOpenIcon : MailIcon} size={size} className={hit} onClick={() => onToggleRead(notification)} />;
  const dismiss = <IconButton key="dismiss" label={asked ? words.itHappened : words.dismiss} icon={asked ? CheckIcon : XIcon} size={size} className={hit} onClick={() => onDismiss(notification)} />;
  return (
    <li data-slot="notification-row" data-key={notification.key} data-stacked={touch || undefined} className="relative flex min-w-0 items-center border-b px-(--bleed) transition-colors last:border-b-0">
      {opens ? (
        <Link to={opens.to} onClick={() => onOpen(notification)} className={cn(press, touch && "content-center")}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={() => onOpen(notification)} className={cn(press, touch && "content-center")}>
          {body}
        </button>
      )}
      <span data-slot="notification-controls" className={cn("flex shrink-0", touch ? "flex-col" : "items-center notification-idle:unseen")}>
        {touch ? [dismiss, toggle] : [toggle, dismiss]}
      </span>
    </li>
  );
}
