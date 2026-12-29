import { copy } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { eventNotes } from "./external-notes.js";
import { parseIcalFeed } from "./external-parse.js";

const window = {
  from: new Date("2026-12-01T00:00:00.000Z"),
  to: new Date("2026-12-31T23:59:59.000Z"),
};

function feed(events: string[], extra = ""): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//Test//EN", ...(extra ? [extra] : []), ...events, "END:VCALENDAR"].join("\r\n");
}

describe("parseIcalFeed", () => {
  test("parses calendar name, timed UTC events, fallback title and filters cancelled events", async () => {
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

    const parsed = await parseIcalFeed(ics, window);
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

  test("expands recurring events with EXDATE and RECURRENCE-ID overrides", async () => {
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

    const parsed = await parseIcalFeed(ics, window);
    expect(parsed.events.map((event) => ({ title: event.title, start: event.startAt.toISOString(), end: event.endAt.toISOString() }))).toEqual([
      { title: "Standup", start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T09:30:00.000Z" },
      { title: "Standup (Late)", start: "2026-12-09T11:00:00.000Z", end: "2026-12-09T11:30:00.000Z" },
    ]);
  });

  test("handles all-day events regardless of transparency", async () => {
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

    const parsed = await parseIcalFeed(ics, window);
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

  test("resolves VTIMEZONE and skips events declined by the calendar owner without hiding others", async () => {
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

    const parsed = await parseIcalFeed(ics, window);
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

  test("extracts location, cleaned notes, and safe URL or conference link", async () => {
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

    const parsed = await parseIcalFeed(ics, window);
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

  test("rejects non-iCal input, a cut-off file and a feed with no readable event", async () => {
    const unreadable = ["BEGIN:VEVENT", "UID:bad", "DTSTART:garbage", "END:VEVENT"];
    for (const source of ["<html>not a calendar</html>", "BEGIN:VCALENDAR\r\nVERSION:2.0", feed(unreadable)]) {
      await expect(parseIcalFeed(source, window)).rejects.toThrow(copy.server.externalCalendar.parseError);
    }
  });

  const vevent = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
  const vtimezone = (id: string, offset: string) => [
    "BEGIN:VTIMEZONE",
    `TZID:${id}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    `TZOFFSETFROM:${offset}`,
    `TZOFFSETTO:${offset}`,
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  const timesOf = async (source: string) =>
    (await parseIcalFeed(source, window)).events.map(({ title, startAt, endAt }) => [title, startAt.toISOString().slice(0, 16), endAt.toISOString().slice(0, 16)]);

  test("shows a moved day once, however its original start is written", async () => {
    const zoned = (time: string) => `TZID=America/New_York:202612${time}`;
    for (const zones of [[], vtimezone("America/New_York", "-0500")]) {
      for (const id of ["RECURRENCE-ID:20261208T150000Z", `RECURRENCE-ID;${zoned("08T100000")}`]) {
        const source = feed([
          ...zones,
          ...vevent("UID:r", "SUMMARY:Weekly", `DTSTART;${zoned("01T100000")}`, `DTEND;${zoned("01T110000")}`, "RRULE:FREQ=WEEKLY;COUNT=2"),
          ...vevent("UID:r", "SUMMARY:Moved", id, `DTSTART;${zoned("08T150000")}`, `DTEND;${zoned("08T160000")}`),
        ]);
        expect(await timesOf(source)).toEqual([
          ["Weekly", "2026-12-01T15:00", "2026-12-01T16:00"],
          ["Moved", "2026-12-08T20:00", "2026-12-08T21:00"],
        ]);
      }
    }
  });

  test("keeps events with no length", async () => {
    const source = feed([...vevent("UID:a", "SUMMARY:Deadline", "DTSTART:20261210T100000Z"), ...vevent("UID:b", "SUMMARY:Reminder", "DTSTART:20261211T100000Z", "DTEND:20261211T100000Z")]);
    expect(await timesOf(source)).toEqual([
      ["Deadline", "2026-12-10T10:00", "2026-12-10T10:00"],
      ["Reminder", "2026-12-11T10:00", "2026-12-11T10:00"],
    ]);
  });

  test("reads times in their own zone, then the feed's, and never in another feed's", async () => {
    const newYork = feed(vevent("UID:a", "SUMMARY:Call", "DTSTART;TZID=America/New_York:20261210T100000", "DURATION:PT1H"));
    const expected = [["Call", "2026-12-10T15:00", "2026-12-10T16:00"]];
    expect(await timesOf(newYork)).toEqual(expected);
    await timesOf(feed([...vtimezone("America/New_York", "+0900"), ...vevent("UID:b", "DTSTART;TZID=America/New_York:20261210T100000", "DURATION:PT1H")]));
    expect(await timesOf(newYork)).toEqual(expected);

    for (const zone of ["", ";TZID=Israel Standard Time"]) {
      const source = feed(vevent("UID:c", "SUMMARY:Local", `DTSTART${zone}:20261210T100000`, `DTEND${zone}:20261210T110000`), "X-WR-TIMEZONE:Asia/Jerusalem");
      expect(await timesOf(source)).toEqual([["Local", "2026-12-10T08:00", "2026-12-10T09:00"]]);
    }
  });

  test("skips what it cannot read and keeps the rest", async () => {
    const good = (uid: string) => vevent(`UID:${uid}`, `SUMMARY:${uid}`, "DTSTART:20261210T100000Z", "DTEND:20261210T110000Z", "this is a stray line");
    const first = feed([...good("one"), ...vevent("UID:x", "DTSTART:garbage"), ...vevent("UID:y", "DTSTART:20261210T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=XX")]);
    const parsed = await parseIcalFeed(`${first}\r\n${feed(good("two"))}`, window);
    expect(parsed.events.map(({ title }) => title)).toEqual(["one", "two"]);
    expect(parsed.skipped).toBe(2);
  });

  test("keeps links in angle brackets and plain signs in notes", () => {
    expect(eventNotes("Join here<https://teams.example.com/l/abc>\nPay 5 < 7 and 9 > 3")).toBe("Join here https://teams.example.com/l/abc\nPay 5 < 7 and 9 > 3");
    expect(eventNotes("Use &amp;lt;b&amp;gt; <b>here</b>")).toBe("Use &lt;b&gt; here");
  });

  test("a long-running series gives the same days as one that starts near the window", async () => {
    const days = async (start: string, rule: string) =>
      (await timesOf(feed(vevent("UID:s", "SUMMARY:S", `DTSTART:${start}`, "DURATION:PT1H", `RRULE:${rule}`, "EXDATE:20261214T100000Z")))).map(([, day]) => day);
    for (const [old, near, rule] of [
      ["19900101T100000Z", "20261130T100000Z", "FREQ=DAILY"],
      ["20200106T100000Z", "20261130T100000Z", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;WKST=MO"],
      ["20200101T100000Z", "20261130T100000Z", "FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR"],
    ] as const) {
      const found = await days(old, rule);
      expect(found.length).toBeGreaterThan(0);
      if (!rule.includes("INTERVAL")) expect(found).toEqual(await days(near, rule));
    }
    expect(await days("20200101T100000Z", "FREQ=DAILY;UNTIL=20261101T000000Z")).toEqual([]);
  });

  test("keeps the nearest events when a feed has too many", async () => {
    const many = Array.from({ length: 5_001 }, (_, index) => vevent(`UID:m${index}`, "DTSTART:20261220T100000Z", "DURATION:PT1H")).flat();
    const { events } = await parseIcalFeed(feed([...many, ...vevent("UID:near", "DTSTART:20261202T100000Z", "DURATION:PT1H")]), window);
    expect(events).toHaveLength(5_000);
    expect(events[0]?.uid).toBe("near");
  });
});
