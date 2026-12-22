import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { externalCalendarSource, externalCalendarUrlMax, normalizeExternalCalendarUrl } from "./external.js";

describe("normalizeExternalCalendarUrl", () => {
  test("accepts https and webcal URLs and detects known providers", () => {
    expect(normalizeExternalCalendarUrl("https://calendar.google.com/calendar/ical/abc/private-123/basic.ics")).toEqual({
      ok: true,
      url: "https://calendar.google.com/calendar/ical/abc/private-123/basic.ics",
      host: "calendar.google.com",
      source: copy.app.settings.calendar.connected.sources.google,
    });

    expect(normalizeExternalCalendarUrl("  webcal://p42-caldav.icloud.com/published/2/xyz  ")).toEqual({
      ok: true,
      url: "https://p42-caldav.icloud.com/published/2/xyz",
      host: "p42-caldav.icloud.com",
      source: copy.app.settings.calendar.connected.sources.icloud,
    });

    expect(externalCalendarSource("outlook.office365.com")).toBe(copy.app.settings.calendar.connected.sources.outlook);
    expect(externalCalendarSource("cal.fastmail.com")).toBe("cal.fastmail.com");
  });

  test("rejects empty, non-https, malformed and oversized URLs", () => {
    expect(normalizeExternalCalendarUrl("   ")).toEqual({ ok: false, message: copy.server.externalCalendar.urlRequiredError });
    expect(normalizeExternalCalendarUrl("http://calendar.google.com/basic.ics")).toEqual({ ok: false, message: copy.server.externalCalendar.urlFormatError });
    expect(normalizeExternalCalendarUrl("not a url")).toEqual({ ok: false, message: copy.server.externalCalendar.urlFormatError });
    expect(normalizeExternalCalendarUrl(`https://example.com/${"a".repeat(externalCalendarUrlMax)}`)).toEqual({
      ok: false,
      message: copy.server.externalCalendar.urlTooLongError,
    });
  });
});
