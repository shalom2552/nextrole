import { copy, type Notification, notificationOpens, notificationWhen, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, MailIcon, MailOpenIcon, XIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { Cue, IconButton } from "../components/IconButton";
import { notificationIcon } from "./look";

const words = copy.app.notifications;

interface NotificationRowProps {
  notification: Notification;
  index: number;
  measure: (element: Element | null) => void;
  today: string;
  touch: boolean;
  onOpen: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  onDismiss: (notification: Notification) => void;
  onDone: (notification: Notification) => void;
}

const press = "grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-option-columns self-stretch py-inbox-row-y px-picker-item-x text-start outline-none";

export function NotificationRow({ notification, index, measure, today, touch, onOpen, onToggleRead, onDismiss, onDone }: NotificationRowProps) {
  const titleId = useId();
  const text = notificationWords(notification, { today });
  if (!text) return null;
  const opens = notificationOpens(notification);
  const Icon = notificationIcon(notification);
  const unread = !notification.read;
  const passedPlanned = notification.kind === "planned" && notification.facts.passed;
  const doable = notification.kind === "reminderDue";
  const wraps = notification.kind === "digest";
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
        {unread && <Cue slot="notification-dot" />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-baseline gap-buttons">
          <span id={titleId} data-slot="notification-title" className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title text-foreground" : "text-body text-muted-foreground")}>
            {text.title}
          </span>
          {!touch && when}
        </span>
        <span data-slot="notification-detail" className={cn("min-h-(--text-caption--line-height) text-caption text-muted-foreground", wraps ? "line-clamp-2 wrap-break-word" : "truncate", wraps && !touch && "min-h-inbox-lines")}>
          {text.detail}
        </span>
        {(touch || !wraps) && (
          <span className="flex min-w-0 text-caption text-muted-foreground">
            <span data-slot="notification-kind" className="min-w-0 truncate">
              {text.kind}
            </span>
            {touch && when}
          </span>
        )}
      </span>
      {unread && <span className="sr-only">{words.unread}</span>}
    </>
  );
  return (
    <li
      ref={measure}
      data-index={index}
      data-slot="notification-row"
      data-key={notification.key}
      data-row
      data-stacked={touch || undefined}
      data-doable={doable || undefined}
      className="relative flex min-w-0 items-center border-b px-(--bleed) transition-colors last:border-b-0"
    >
      {opens ? (
        <Link to={opens.to} onClick={() => onOpen(notification)} className={cn(press, touch && "content-center")}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={() => onOpen(notification)} className={cn(press, touch && "content-center")}>
          {body}
        </button>
      )}
      <span data-slot="notification-controls" className={cn("flex shrink-0 flex-col items-end", !touch && "row-idle:unseen")}>
        <span className="flex">
          {doable && (
            <IconButton
              label={copy.records.notes.markDone.label(text.title)}
              tooltip={copy.records.notes.markDone.tooltip}
              icon={CheckIcon}
              size={size}
              className={hit}
              data-row-action="done"
              onClick={() => onDone(notification)}
            />
          )}
          <IconButton
            label={passedPlanned ? words.itHappened : words.dismiss}
            icon={passedPlanned ? CheckIcon : XIcon}
            size={size}
            className={hit}
            aria-describedby={titleId}
            onClick={() => onDismiss(notification)}
          />
        </span>
        <IconButton label={unread ? words.markRead : words.markUnread} icon={unread ? MailOpenIcon : MailIcon} size={size} className={hit} aria-describedby={titleId} onClick={() => onToggleRead(notification)} />
      </span>
    </li>
  );
}
