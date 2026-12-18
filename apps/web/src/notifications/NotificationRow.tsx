import { copy, type Notification, notificationOpens, notificationWhen, notificationWords } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, MailIcon, MailOpenIcon, XIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useId } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notificationIcon } from "./look";
import { type RowAction, useRowSwipe } from "./row-swipe";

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

const press = "col-span-2 col-start-1 row-span-2 row-start-1 grid grid-cols-subgrid grid-rows-subgrid min-w-0 text-start outline-none after:absolute after:inset-0";

const chip = "px-chip-x text-caption";

function doneLabel(notification: Notification, title: string): string | undefined {
  if (notification.kind === "followUpDue") return copy.dashboard.kinds.followUpsDue.done.label(notification.facts.name);
  if (notification.kind === "reminderDue") return copy.records.notes.markDone.label(title);
  return undefined;
}

export function NotificationRow({ notification, index, measure, today, touch, onOpen, onToggleRead, onDismiss, onDone }: NotificationRowProps) {
  const titleId = useId();
  const unread = !notification.read;
  const passedPlanned = notification.kind === "planned" && notification.facts.passed;
  const doable = notification.kind === "reminderDue" || notification.kind === "followUpDue";
  const main: RowAction | undefined = doable
    ? { label: words.done, icon: CheckIcon, run: () => onDone(notification), leaves: true }
    : passedPlanned
      ? { label: words.itHappened, icon: CheckIcon, run: () => onDismiss(notification), leaves: true }
      : undefined;
  const dismiss: RowAction = { label: words.dismiss, icon: XIcon, run: () => onDismiss(notification), leaves: true };
  const read: RowAction = { label: unread ? words.markRead : words.markUnread, icon: unread ? MailOpenIcon : MailIcon, run: () => onToggleRead(notification) };
  const first = main ?? read;
  const swipe = useRowSwipe({ enabled: touch, left: dismiss, right: first });
  const text = notificationWords(notification, { today });
  if (!text) return null;
  const opens = notificationOpens(notification);
  const Icon = notificationIcon(notification);
  const body: ReactNode = (
    <>
      <span className="col-span-2 flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-buttons">
          <span id={titleId} data-slot="notification-title" className={cn("min-w-0 flex-1 truncate", unread ? "text-row-title text-foreground" : "text-body text-muted-foreground")}>
            {text.title}
          </span>
          {unread && <span aria-hidden data-slot="notification-dot" className="size-cue shrink-0 rounded-chip bg-primary-ink" />}
          {unread && <span className="sr-only">{words.unread}</span>}
        </span>
        <span data-slot="notification-detail" className={cn("text-caption text-muted-foreground", notification.kind === "digest" ? "line-clamp-2 wrap-break-word" : "truncate")}>
          {text.detail}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-chips self-center text-caption text-muted-foreground">
        <Icon aria-hidden className="size-icon shrink-0" />
        <span className="min-w-0 truncate">
          <span data-slot="notification-kind">{text.kind}</span>
          {copy.common.separator}
          <span data-slot="notification-when">{notificationWhen(notification, { today })}</span>
        </span>
      </span>
    </>
  );
  return (
    <li
      ref={measure}
      data-index={index}
      data-slot="notification-row"
      data-key={notification.key}
      data-row
      style={swipe.offset ? ({ "--notification-swipe": `${swipe.offset}px` } as CSSProperties) : undefined}
      data-swiping={swipe.dragging || undefined}
      className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_auto] gap-x-buttons gap-y-chips overflow-hidden row-rule rule-start-inbox px-[calc(var(--bleed)+var(--spacing-picker-item-x))] py-inbox-row-y transition-colors"
      {...swipe.handlers}
    >
      {opens ? (
        <Link to={opens.to} search={opens.search} draggable={false} onClick={() => onOpen(notification)} className={press}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={() => onOpen(notification)} className={press}>
          {body}
        </button>
      )}
      <span data-slot="notification-controls" className="relative col-start-2 row-start-2 flex items-center gap-buttons">
        <Button
          variant="outline"
          size="sm"
          className={chip}
          aria-label={doneLabel(notification, text.title)}
          aria-describedby={doable ? undefined : titleId}
          data-row-action={doable ? "done" : undefined}
          onClick={first.run}
        >
          <first.icon aria-hidden />
          {first.label}
        </Button>
        <Button variant="outline" size="sm" className={cn(chip, "text-muted-foreground")} aria-describedby={titleId} onClick={dismiss.run}>
          <dismiss.icon aria-hidden />
          {dismiss.label}
        </Button>
      </span>
      {swipe.reveal}
    </li>
  );
}
