import { copy } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { parseIcalFeed } from "./external-parse.js";

const window = {
  from: new Date("2026-12-01T00:00:00.000Z"),
  to: new Date("2026-12-31T23:59:59.000Z"),
};

function feed(events: string[], extra = ""): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//Test//EN", ...(extra ? [extra] : []), ...events, "END:VCALENDAR"].join("\r\n");
}

describe("parseIcalFeed", () => {
  test("parses calendar name, timed UTC events, fallback title and filters cancelled events", () => {
    const ics = feed(
      [
        "BEGIN:VEVENT",
        "UID:dentist-1",
        "SUMMARY:Dentist",
        "DTSTART:20261210T153000Z",
        "DTEND:20261210T163000Z",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:untitled-1",
        "DTSTART:20261211T090000Z",
        "DURATION:PT45M",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:cancelled-1",
        "SUMMARY:Cancelled Call",
        "STATUS:CANCELLED",
        "DTSTART:20261210T100000Z",
        "DTEND:20261210T110000Z",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:free-1",
        "SUMMARY:Working from home",
        "TRANSP:TRANSPARENT",
        "DTSTART:20261210T080000Z",
        "DTEND:20261210T170000Z",
        "END:VEVENT",
      ],
      "X-WR-CALNAME:Personal",
    );

    const parsed = parseIcalFeed(ics, window);
    expect(parsed.name).toBe("Personal");
    expect(parsed.events).toEqual([
      {
        uid: "free-1",
        title: "Working from home",
        startAt: new Date("2026-12-10T08:00:00.000Z"),
        endAt: new Date("2026-12-10T17:00:00.000Z"),
        allDay: false,
        location: null,
        description: null,
        url: null,
      },
      {
        uid: "dentist-1",
        title: "Dentist",
        startAt: new Date("2026-12-10T15:30:00.000Z"),
        endAt: new Date("2026-12-10T16:30:00.000Z"),
        allDay: false,
        location: null,
        description: null,
        url: null,
      },
      {
        uid: "untitled-1",
        title: copy.calendar.busyFallback,
        startAt: new Date("2026-12-11T09:00:00.000Z"),
        endAt: new Date("2026-12-11T09:45:00.000Z"),
        allDay: false,
        location: null,
        description: null,
        url: null,
      },
    ]);
  });

  test("expands recurring events with EXDATE and RECURRENCE-ID overrides", () => {
    const ics = feed([
      "BEGIN:VEVENT",
      "UID:standup-1",
      "SUMMARY:Standup",
      "DTSTART:20261207T090000Z",
      "DTEND:20261207T093000Z",
      "RRULE:FREQ=DAILY;COUNT=4",
      "EXDATE:20261208T090000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:standup-1",
      "RECURRENCE-ID:20261209T090000Z",
      "SUMMARY:Standup (Late)",
      "DTSTART:20261209T110000Z",
      "DTEND:20261209T113000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:standup-1",
      "RECURRENCE-ID:20261210T090000Z",
      "STATUS:CANCELLED",
      "DTSTART:20261210T090000Z",
      "DTEND:20261210T093000Z",
      "END:VEVENT",
    ]);

    const parsed = parseIcalFeed(ics, window);
    expect(parsed.events.map((event) => ({ title: event.title, start: event.startAt.toISOString(), end: event.endAt.toISOString() }))).toEqual([
      { title: "Standup", start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T09:30:00.000Z" },
      { title: "Standup (Late)", start: "2026-12-09T11:00:00.000Z", end: "2026-12-09T11:30:00.000Z" },
    ]);
  });

  test("handles all-day events regardless of transparency", () => {
    const ics = feed([
      "BEGIN:VEVENT",
      "UID:ooo-1",
      "SUMMARY:Out of Office",
      "DTSTART;VALUE=DATE:20261224",
      "DTEND;VALUE=DATE:20261226",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:holiday-1",
      "SUMMARY:Holiday",
      "TRANSP:TRANSPARENT",
      "DTSTART;VALUE=DATE:20261225",
      "DTEND;VALUE=DATE:20261226",
      "END:VEVENT",
    ]);

    const parsed = parseIcalFeed(ics, window);
    expect(parsed.events).toEqual([
      {
        uid: "ooo-1",
        title: "Out of Office",
        startAt: new Date("2026-12-24T00:00:00.000Z"),
        endAt: new Date("2026-12-26T00:00:00.000Z"),
        allDay: true,
        location: null,
        description: null,
        url: null,
      },
      {
        uid: "holiday-1",
        title: "Holiday",
        startAt: new Date("2026-12-25T00:00:00.000Z"),
        endAt: new Date("2026-12-26T00:00:00.000Z"),
        allDay: true,
        location: null,
        description: null,
        url: null,
      },
    ]);
  });

  test("resolves VTIMEZONE and skips events declined by the calendar owner without hiding others", () => {
    const ics = feed(
      [
        "BEGIN:VTIMEZONE",
        "TZID:America/New_York",
        "BEGIN:STANDARD",
        "DTSTART:19701101T020000",
        "TZOFFSETFROM:-0400",
        "TZOFFSETTO:-0500",
        "END:STANDARD",
        "END:VTIMEZONE",
        "BEGIN:VEVENT",
        "UID:ny-1",
        "SUMMARY:Team Sync",
        "DTSTART;TZID=America/New_York:20261215T100000",
        "DTEND;TZID=America/New_York:20261215T110000",
        "ATTENDEE;PARTSTAT=DECLINED:mailto:coworker@example.com",
        "ATTENDEE;PARTSTAT=ACCEPTED:mailto:me@example.com",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:declined-1",
        "SUMMARY:Optional Lunch",
        "DTSTART:20261215T120000Z",
        "DTEND:20261215T130000Z",
        "ATTENDEE;PARTSTAT=DECLINED:mailto:me@example.com",
        "END:VEVENT",
      ],
      "X-WR-CALNAME:me@example.com",
    );

    const parsed = parseIcalFeed(ics, window);
    expect(parsed.events).toEqual([
      {
        uid: "ny-1",
        title: "Team Sync",
        startAt: new Date("2026-12-15T15:00:00.000Z"),
        endAt: new Date("2026-12-15T16:00:00.000Z"),
        allDay: false,
        location: null,
        description: null,
        url: null,
      },
    ]);
  });

  test("extracts location, cleaned notes, and safe URL or conference link", () => {
    const ics = feed([
      "BEGIN:VEVENT",
      "UID:details-1",
      "SUMMARY:Interview",
      "DTSTART:20261212T100000Z",
      "DTEND:20261212T110000Z",
      "LOCATION:Room 4B",
      "URL:https://meet.example.com/abc",
      'DESCRIPTION:<p>Bring <b>notes</b> &amp; questions.</p><br><a href="https://docs.example.com/prep">Prep doc</a>',
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:details-2",
      "SUMMARY:Call",
      "DTSTART:20261212T120000Z",
      "DTEND:20261212T123000Z",
      "URL:javascript:alert(1)",
      "CONFERENCE;VALUE=URI:https://video.example.com/room",
      "END:VEVENT",
    ]);

    const parsed = parseIcalFeed(ics, window);
    expect(parsed.events[0]).toMatchObject({
      uid: "details-1",
      location: "Room 4B",
      url: "https://meet.example.com/abc",
      description: "Bring notes & questions.\n\nPrep doc (https://docs.example.com/prep)",
    });
    expect(parsed.events[1]).toMatchObject({
      uid: "details-2",
      location: null,
      url: "https://video.example.com/room",
      description: null,
    });
  });

  test("rejects non-iCal input", () => {
    expect(() => parseIcalFeed("<html>not a calendar</html>", window)).toThrow();
  });
});
