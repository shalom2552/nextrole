import { copy, daysAfter, type ExternalCalendarEvent, formatClock, formatClockRange, formatDay, zonedWall } from "@nextrole/shared";
import { ArrowUpRightIcon, ExternalLinkIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { IconButton } from "../components/IconButton";
import { RecordProperty } from "../components/RecordLayout";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { settingsSections } from "../settings/layout";
import { settingsSectionPath } from "../settings/paths";
import { panelFieldsLook } from "./panel-parts";

interface ExternalEventPanelProps {
  event: ExternalCalendarEvent | null;
  today: string;
  timeZone: string;
  onClose: () => void;
}

const details = copy.calendar.eventDetails;
const calendarSettingsPath = settingsSectionPath(settingsSections.calendar);
const urlPattern = /https?:\/\/[^\s<>()]+/g;

function safeHref(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function dayLabel(day: string, today: string): string {
  return formatDay(day, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  });
}

function whenOf(event: ExternalCalendarEvent, today: string, timeZone: string): string {
  if (event.allDay) {
    const startDay = event.startAt.slice(0, 10);
    const endDay = daysAfter(event.endAt.slice(0, 10), -1);
    const span = endDay > startDay ? `${dayLabel(startDay, today)} ${copy.calendar.timeTo} ${dayLabel(endDay, today)}` : dayLabel(startDay, today);
    return copy.calendar.allDayOf(span);
  }
  const start = zonedWall(event.startAt, timeZone);
  const end = zonedWall(event.endAt, timeZone);
  if (start.day === end.day) {
    return copy.calendar.dayAt(dayLabel(start.day, today), formatClockRange(event.startAt, event.endAt, timeZone));
  }
  const from = copy.calendar.dayAt(dayLabel(start.day, today), formatClock(event.startAt, timeZone));
  const to = copy.calendar.dayAt(dayLabel(end.day, today), formatClock(event.endAt, timeZone));
  return `${from} ${copy.calendar.timeTo} ${to}`;
}

function displayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return url;
  }
}

function renderLinkedText(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let match = urlPattern.exec(text);
  while (match !== null) {
    const start = match.index;
    let raw = match[0];
    while (raw.length > 0 && /[.,;:!?)]/.test(raw[raw.length - 1] ?? "")) raw = raw.slice(0, -1);
    if (start > last) parts.push(text.slice(last, start));
    const href = safeHref(raw);
    if (href) {
      parts.push(
        <a key={`${start}:${href}`} href={href} target="_blank" rel="noopener noreferrer" className="text-primary-ink underline underline-offset-2 hover:text-foreground">
          {raw}
        </a>,
      );
    } else {
      parts.push(raw);
    }
    last = start + raw.length;
    match = urlPattern.exec(text);
  }
  urlPattern.lastIndex = 0;
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function ExternalEventPanel({ event, today, timeZone, onClose }: ExternalEventPanelProps) {
  const [held, setHeld] = useState(event);
  if (event && event !== held) setHeld(event);
  const shown = event ?? held;
  const locationHref = shown?.location ? safeHref(shown.location) : null;

  return (
    <ResponsiveDialog
      side
      open={event !== null}
      onOpenChange={(open) => !open && onClose()}
      title={shown?.title ?? copy.calendar.busyFallback}
      label={shown?.calendarName}
      headEnd={<IconButton label={copy.calendar.connectedCalendars} icon={ArrowUpRightIcon} size="icon" to={calendarSettingsPath} />}
    >
      {shown && (
        <DialogViewBody>
          <div className={panelFieldsLook}>
            <h3 className="text-panel-name wrap-break-word text-foreground">{shown.title}</h3>
            <div data-slot="record-properties" className="flex flex-col">
              <RecordProperty label={details.when}>
                <p className="text-body text-foreground tabular-nums">{whenOf(shown, today, timeZone)}</p>
              </RecordProperty>
              <RecordProperty label={details.calendar}>
                <div className="flex min-w-0 flex-wrap items-center gap-chips">
                  <span className="truncate text-body text-foreground">{shown.calendarName}</span>
                  <span className="rounded-chip bg-muted px-calendar-chip-x text-caption text-muted-foreground">{details.readOnly}</span>
                </div>
              </RecordProperty>
              {shown.location && (
                <RecordProperty label={details.location}>
                  {locationHref ? (
                    <a
                      href={locationHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 items-center gap-inline text-body text-primary-ink underline underline-offset-2 hover:text-foreground"
                    >
                      <span className="min-w-0 truncate">{displayUrl(locationHref)}</span>
                      <ExternalLinkIcon aria-hidden className="size-icon shrink-0" />
                    </a>
                  ) : (
                    <p className="select-text wrap-break-word text-body text-foreground">{shown.location}</p>
                  )}
                </RecordProperty>
              )}
              {shown.url && (
                <RecordProperty label={details.link}>
                  <a
                    href={shown.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-w-0 items-center gap-inline text-body text-primary-ink underline underline-offset-2 hover:text-foreground"
                  >
                    <span className="min-w-0 truncate">{displayUrl(shown.url)}</span>
                    <ExternalLinkIcon aria-hidden className="size-icon shrink-0" />
                  </a>
                </RecordProperty>
              )}
            </div>
            {shown.description && (
              <section className="flex flex-col gap-label border-t pt-cards">
                <h4 className="text-field-label text-faint">{details.notes}</h4>
                <p className="select-text whitespace-pre-wrap wrap-break-word text-body text-foreground">{renderLinkedText(shown.description)}</p>
              </section>
            )}
          </div>
        </DialogViewBody>
      )}
    </ResponsiveDialog>
  );
}
