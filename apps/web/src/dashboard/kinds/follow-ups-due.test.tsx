import {
  changeToast,
  applicationType,
  contactType,
  copy,
  emptyEntityValues,
  type EntityRecord,
  followUpsPath,
  localInstant,
  organizationType,
  showMax,
  type Widget,
  defaultDashboard,
} from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { failedBecause } from "../../api/client";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { waitingPath } from "../../interactions/api";
import { answerEmpty, noWaiting } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import followUpsDue from "./follow-ups-due";

const words = copy.dashboard.kinds.followUpsDue;
const due = copy.app.notifications.followUpDue;
const hourMs = 3_600_000;
const now = new Date(2026, 10, 27, 12);
const at = (hours: number) => new Date(now.getTime() + hours * hourMs).toISOString();
const localMidnight = (days: number) => new Date(2026, 10, 27 + days).toISOString();
const localInstantAt = (day: string, hours: number, minutes: number) => localInstant(day, hours, minutes).toISOString();
const localMidnightOf = (day: string) => localInstant(day).toISOString();

const followUp = (when: string, note: string | null = null, timed = true) => ({ followUp: { at: when, timed, note } });
const contact = (n: number, name: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(contactType), name, ...values });
const acme = testRecord(90, { ...emptyEntityValues(organizationType), name: "Acme" });
const application = (n: number, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(applicationType), organization: acme.id, ...values });

let api: ReturnType<typeof fakeEntitiesApi>;

let narrowAgain = () => {};

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
  narrowAgain = drawWidgetsWide();
});

const desktopWidth = window.innerWidth;

afterEach(() => {
  narrowAgain();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.innerWidth = desktopWidth;
});

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: followUpsDue.slug, width: 1, home: "main", stack: 0, options });

type Answer = (url: string) => Response | Promise<Response> | undefined;

function serve(answer?: Answer, write?: Answer) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => (url === waitingPath ? answer?.(url) : url === followUpsPath ? write?.(url) : undefined) ?? api.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  return () => fetch.mock.calls.filter(([url]) => url === waitingPath).length;
}

function renderWidgets(records: Record<string, EntityRecord[]>, widgets: Widget[], answer?: Answer, write?: Answer) {
  api = fakeEntitiesApi({
    records: { contacts: [], organizations: [acme], applications: [], interactions: [], ...records },
    fallback: answerEmpty,
    dashboard: { ...defaultDashboard, widgets },
  });
  const reads = serve(answer, write);
  const component = () => (
    <>
      {widgets.map((one) => (
        <WidgetFrame menu={soleCard} key={one.id} shown={{ widget: one, kind: followUpsDue, title: followUpsDue.words.title }} />
      ))}
    </>
  );
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return reads;
}

const region = () => screen.findByRole("region", { name: words.title });
const rowTitles = (box: HTMLElement) =>
  within(box)
    .queryAllByText((_, element) => element?.getAttribute("data-slot") === "linked-row-title")
    .map((title) => title.textContent);

test("Follow-Ups Due is a known kind from its file alone, placed once", () => {
  expect(widgetKinds).toContain(followUpsDue);
  expect(followUpsDue.several).toBe(false);
  expect(followUpsDue.width).toBe(1);
});

test("it lists the Follow-Ups due, most overdue first, each saying how overdue, and leaves out the ones ahead", async () => {
  renderWidgets(
    {
      contacts: [
        contact(1, "Daniel Ross", followUp(at(-2))),
        contact(2, "Maya Collins", followUp(at(-3 * 24))),
        contact(3, "Noa Cohen", followUp(at(2))),
        contact(4, "Lior Ben-David", followUp(localMidnight(0), null, false)),
        contact(5, "Amit Levi"),
      ],
      applications: [application(6, followUp(at(-24)))],
    },
    [widget(1)],
  );
  const box = await region();

  await waitFor(() => expect(within(box).getAllByRole("listitem")).toHaveLength(4));
  const titles = rowTitles(box);
  expect(titles[0]).toBe("Maya Collins");
  expect(titles[1]).toContain("Acme");
  expect(titles.slice(2)).toEqual(["Lior Ben-David", "Daniel Ross"]);
  const links = within(box).getAllByRole("link");
  expect(within(links[0] as HTMLElement).getByText(due.overdue(3))).toBeDefined();
  expect(within(links[1] as HTMLElement).getByText(due.overdue(1))).toBeDefined();
  expect(within(links[2] as HTMLElement).getByText(due.dueToday)).toBeDefined();
  expect(within(links[3] as HTMLElement).getByText(due.dueToday)).toBeDefined();
  expect(
    links.map((link) =>
      within(link)
        .getByText(/overdue|today/i)
        .getAttribute("data-tone"),
    ),
  ).toEqual(["overdue", "overdue", "due", "due"]);
  expect(box.textContent).not.toContain("Noa Cohen");
  expect(box.textContent).not.toContain(copy.dashboard.more(4, 4));
});

test("each row opens its record, and its second line is the Follow-Up's note when it has one", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5), "Send her the updated resume."))], applications: [application(2, followUp(at(-1)))] }, [widget(1)]);
  const box = await region();

  const maya = await within(box).findByRole("link", { name: /Maya Collins/ });
  expect(maya.getAttribute("href")).toBe(`/contacts/${testId(1)}`);
  expect(within(maya).getByText("Send her the updated resume.")).toBeDefined();
  const acmeRow = within(box).getByRole("link", { name: /Acme/ });
  expect(acmeRow.getAttribute("href")).toBe(`/applications/${testId(2)}`);
  expect(acmeRow.querySelectorAll("[title]")).toHaveLength(1);
});

const secondLine = (row: HTMLElement) => row.querySelector("[data-slot=linked-row-title]")?.nextElementSibling ?? null;

test("a row with no note has no empty second line and keeps the height of a row with one", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5), "Send her the updated resume.")), contact(2, "Daniel Ross", followUp(at(-1)))] }, [widget(1)]);
  const box = await region();

  const maya = await within(box).findByRole("link", { name: /Maya Collins/ });
  const daniel = within(box).getByRole("link", { name: /Daniel Ross/ });
  expect(secondLine(maya)?.textContent).toBe("Send her the updated resume.");
  expect(secondLine(daniel)).toBeNull();
  expect(daniel.closest("li")?.className).toBe(maya.closest("li")?.className);
  expect(within(daniel).getByText(due.dueToday)).toBeDefined();
});

test("on a phone how overdue goes on the second line before the note, so the name keeps the width", async () => {
  window.innerWidth = 360;
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5 * 24), "Send her the updated resume.")), contact(2, "Daniel Ross", followUp(at(-24)))] }, [widget(1)]);
  const box = await region();

  const maya = await within(box).findByRole("link", { name: /Maya Collins/ });
  const daniel = within(box).getByRole("link", { name: /Daniel Ross/ });
  expect([...(secondLine(maya)?.children ?? [])].map((part) => part.textContent)).toEqual([due.overdue(5), "·Send her the updated resume."]);
  expect(secondLine(daniel)?.textContent).toBe(due.overdue(1));
  expect(within(maya).getByText(due.overdue(5)).getAttribute("data-tone")).toBe("overdue");
  for (const row of [maya, daniel]) expect(row.children).toHaveLength(1);
});

test("a Widget too narrow for the day words at the end draws phone rows on a computer too", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(320);
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5 * 24), "Send her the updated resume."))] }, [widget(1)]);
  const box = await region();

  const maya = await within(box).findByRole("link", { name: /Maya Collins/ });
  expect([...(secondLine(maya)?.children ?? [])].map((part) => part.textContent)).toEqual([due.overdue(5), "·Send her the updated resume."]);
  expect(maya.closest("li")?.hasAttribute("data-when-first")).toBe(true);
});

const showEach = [widget(1), widget(2, { show: 10 }), widget(3, { show: 20 })];

const shownBoxes = async () => (await screen.findAllByRole("region", { name: words.title })) as [HTMLElement, HTMLElement, HTMLElement];

test("it lists up to the Show limit and says how many there are", async () => {
  const contacts = Array.from({ length: 12 }, (_, i) => contact(i + 1, `Contact ${i + 1}`, followUp(at(-(i + 1)))));
  renderWidgets({ contacts }, showEach);
  const [five, ten, twenty] = await shownBoxes();

  await waitFor(() => expect(within(five).getAllByRole("listitem")).toHaveLength(5));
  expect(rowTitles(five)[0]).toBe("Contact 12");
  expect(within(five).getByText(copy.dashboard.more(5, 12))).toBeDefined();
  expect(within(ten).getAllByRole("listitem")).toHaveLength(10);
  expect(within(ten).getByText(copy.dashboard.more(10, 12))).toBeDefined();
  expect(within(twenty).getAllByRole("listitem")).toHaveLength(12);
  expect(twenty.textContent).not.toContain(copy.dashboard.more(12, 12));
});

test("Show 5, 10 and 20 each draw from the one cut answer, and the count line reads the server's total", async () => {
  const rows = Array.from({ length: showMax }, (_, i) => ({ record: { type: "contacts", id: testId(i + 1) }, name: `Contact ${i + 1}`, at: at(-(showMax - i)), detail: null }));
  const total = showMax + 17;
  const reads = renderWidgets({}, showEach, () => Response.json({ ...noWaiting, states: { ...noWaiting.states, followUpDue: { rows, total } } }));
  const [five, ten, twenty] = await shownBoxes();

  await waitFor(() => expect(within(twenty).getAllByRole("listitem")).toHaveLength(showMax));
  expect(rowTitles(five)).toEqual(rows.slice(0, 5).map((row) => row.name));
  expect(rowTitles(ten)).toEqual(rows.slice(0, 10).map((row) => row.name));
  expect(within(five).getByText(copy.dashboard.more(5, total))).toBeDefined();
  expect(within(ten).getByText(copy.dashboard.more(10, total))).toBeDefined();
  expect(within(twenty).getByText(copy.dashboard.more(showMax, total))).toBeDefined();
  expect(reads()).toBe(1);
});

test("the fake api answers the Widgets' cut: the largest Show choice, with the total of all", async () => {
  const contacts = Array.from({ length: showMax + 3 }, (_, i) => contact(i + 1, `Contact ${i + 1}`, followUp(at(-(i + 1)))));
  renderWidgets({ contacts }, showEach);
  const [, , twenty] = await shownBoxes();

  await waitFor(() => expect(within(twenty).getAllByRole("listitem")).toHaveLength(showMax));
  expect(within(twenty).getByText(copy.dashboard.more(showMax, showMax + 3))).toBeDefined();
});

test("picking a Show limit in the gear saves it as the Widget's option", async () => {
  renderWidgets({}, [widget(1)]);

  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.settings(words.title) }));
  const menu = await screen.findByRole("dialog", { name: copy.dashboard.settings(words.title) });
  fireEvent.click(within(within(menu).getByRole("group", { name: copy.dashboard.show })).getByRole("option", { name: words.shown(10) }));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { show: 10 } } } }]));
});

test("with nothing due it says how Follow-Ups get here", async () => {
  renderWidgets({ contacts: [contact(1, "Noa Cohen", followUp(at(2)))] }, [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
});

test("it shows loading rows, then a failed load with Retry that reads again", async () => {
  let fail: (answer: Response) => void = () => {};
  const failed = new Promise<Response>((resolve) => {
    fail = resolve;
  });
  let first = true;
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-1)))] }, [widget(1)], () => {
    if (!first) return undefined;
    first = false;
    return failed;
  });
  const box = await region();

  expect(within(box).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  fail(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const alert = await within(box).findByRole("alert");
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(box).findByText("Maya Collins")).toBeDefined();
});

test("two waiting Widgets share one read of the waiting list", async () => {
  const reads = renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-1)))] }, [widget(1), widget(2)]);

  await waitFor(() => expect(screen.getAllByText("Maya Collins")).toHaveLength(2));
  expect(reads()).toBe(1);
});

test("a Follow-Up shows once its time comes, with no reload", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  renderWidgets({ contacts: [contact(1, "Noa Cohen", followUp(at(0.5)))] }, [widget(1)]);
  const box = await region();
  expect(await within(box).findByText(words.empty.title)).toBeDefined();

  await act(() => vi.advanceTimersByTimeAsync(0.5 * hourMs + 2000));

  expect(await within(box).findByText("Noa Cohen")).toBeDefined();
  expect(within(box).getByText(due.dueToday)).toBeDefined();
});

const doneButton = (box: HTMLElement, name: string) => within(box).getByRole("button", { name: words.done.label(name) });
const pushButton = (box: HTMLElement, name: string) => within(box).getByRole("button", { name: words.push.label(name) });
const rowOf = (box: HTMLElement, name: string) =>
  within(box)
    .getByRole("link", { name: new RegExp(name) })
    .closest("li") as HTMLElement;
const held = () => new Promise<Response>(() => {});

test("each row has Done and Push after its link, so Tab reaches the link and then each button", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5)))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Maya Collins");

  const row = rowOf(box, "Maya Collins");
  const stops = [within(row).getByRole("link"), doneButton(box, "Maya Collins"), pushButton(box, "Maya Collins")];
  expect([...row.querySelectorAll("a, button, [tabindex]")]).toEqual(stops);
  expect(stops.map((stop) => [stop.tabIndex, stop.closest("[inert]"), stop === stops[0] || stop.closest("a") === null])).toEqual(stops.map(() => [0, null, true]));
});

test("Done clears the row's Follow-Up in one write, the row leaves at once, the next row takes its place, and the count is the server's total less one", async () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({
    record: { type: "contacts", id: testId(i + 1) },
    records: [{ type: "contacts", id: testId(i + 1) }],
    name: `Contact ${i + 1}`,
    at: at(-(10 - i)),
    detail: null,
    followUp: { at: at(-(10 - i)), timed: false, note: null },
  }));
  let reads = 0;
  renderWidgets({}, [widget(1)], () => {
    reads += 1;
    return reads === 1 ? Response.json({ ...noWaiting, states: { ...noWaiting.states, followUpDue: { rows, total: 40 } } }) : held();
  });
  const box = await region();
  await within(box).findByText(copy.dashboard.more(5, 40));

  fireEvent.click(doneButton(box, "Contact 1"));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Contact 2", "Contact 3", "Contact 4", "Contact 5", "Contact 6"]));
  expect(within(box).getByText(copy.dashboard.more(5, 39))).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: followUpsPath, body: { records: [{ type: "contacts", id: testId(1) }], followUp: null } }]);
});

test("focus on a leaving row's Done moves to Done on the next row, else the previous, else the Widget body", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5))), contact(2, "Daniel Ross", followUp(at(-4))), contact(3, "Noa Cohen", followUp(at(-3)))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Noa Cohen");

  doneButton(box, "Daniel Ross").focus();
  fireEvent.click(doneButton(box, "Daniel Ross"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Noa Cohen")));

  fireEvent.click(doneButton(box, "Noa Cohen"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Maya Collins")));

  fireEvent.click(doneButton(box, "Maya Collins"));
  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(document.activeElement).toBe(box.querySelector("[data-slot=widget-body]"));
});

test("Done takes the row out on press, before the write answers, the count drops at once, and a second press sends nothing", async () => {
  let sent = 0;
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5))), contact(2, "Daniel Ross", followUp(at(-4)))] }, [widget(1)], undefined, () => {
    sent += 1;
    return held();
  });
  const box = await region();
  await within(box).findByText("Daniel Ross");
  const done = doneButton(box, "Maya Collins");

  fireEvent.click(done);
  fireEvent.click(done);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Daniel Ross"]));
  fireEvent.click(done);
  expect(sent).toBe(1);
});

test("a press on a row whose write is out sends nothing, and the row says it is busy", async () => {
  let sent = 0;
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(localMidnight(-3), null, false))] }, [widget(1)], undefined, () => {
    sent += 1;
    return held();
  });
  const box = await region();
  await within(box).findByText("Maya Collins");

  fireEvent.click(pushButton(box, "Maya Collins"));
  const menu = await dayMenu("Maya Collins");
  fireEvent.click(within(menu).getByRole("option", { name: copy.dashboard.days.chooseDay }));
  fireEvent.change(within(menu).getByLabelText(copy.dashboard.days.day), { target: { value: "2026-11-26" } });
  fireEvent.click(within(menu).getByRole("button", { name: copy.dashboard.days.push }));

  const row = rowOf(box, "Maya Collins");
  await waitFor(() => expect(row.getAttribute("aria-busy")).toBe("true"));
  expect(doneButton(box, "Maya Collins").getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(doneButton(box, "Maya Collins"));
  expect(sent).toBe(1);
  expect(within(row).getByRole("link").getAttribute("href")).toBe(`/contacts/${testId(1)}`);
});

const three = () => [contact(1, "Maya Collins", followUp(at(-5))), contact(2, "Daniel Ross", followUp(at(-4), "Ask about the offer")), contact(3, "Noa Cohen", followUp(at(-3)))];

test("a failed Done puts the row back where it was, with focus back on its Done, and says what failed", async () => {
  renderWidgets({ contacts: three() }, [widget(1)], undefined, () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const box = await region();
  await within(box).findByText("Noa Cohen");

  doneButton(box, "Daniel Ross").focus();
  fireEvent.click(doneButton(box, "Daniel Ross"));

  expect(await screen.findByText(failedBecause(words.done.error, copy.common.unexpectedError))).toBeDefined();
  await waitFor(() => expect(rowTitles(box)).toEqual(["Maya Collins", "Daniel Ross", "Noa Cohen"]));
  expect(document.activeElement).toBe(doneButton(box, "Daniel Ross"));
  expect(rowOf(box, "Daniel Ross").hasAttribute("aria-busy")).toBe(false);
  expect(doneButton(box, "Daniel Ross").hasAttribute("aria-disabled")).toBe(false);
});

function serveUndo() {
  const before = api.records.contacts ?? [];
  const sent = globalThis.fetch;
  const undone: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!url.startsWith("/api/changes/")) return sent(url, init);
    undone.push(url);
    api.records.contacts = before;
    return Response.json({ undone: { id: testId(99), label: words.title } });
  });
  return undone;
}

test("after the toast's Undo, focus lands on the same button of the row that came back", async () => {
  renderWidgets({ contacts: three() }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Noa Cohen");
  const undone = serveUndo();

  doneButton(box, "Daniel Ross").focus();
  fireEvent.click(doneButton(box, "Daniel Ross"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Noa Cohen")));
  const undo = await screen.findByRole("button", { name: copy.app.undo.button });
  undo.focus();
  fireEvent.click(undo);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Maya Collins", "Daniel Ross", "Noa Cohen"]));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Daniel Ross")));
  expect(undone).toHaveLength(1);
});

test("after Ctrl+Z, focus lands on the same button of the row that came back", async () => {
  renderWidgets({ contacts: three() }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Noa Cohen");
  const undone = serveUndo();

  pushButton(box, "Maya Collins").focus();
  fireEvent.click(pushButton(box, "Maya Collins"));
  fireEvent.click(within(await dayMenu("Maya Collins")).getByRole("option", { name: new RegExp(`^${copy.dashboard.days.tomorrow}`) }));
  await waitFor(() => expect(document.activeElement).toBe(pushButton(box, "Daniel Ross")));
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  await waitFor(() => expect(rowTitles(box)).toEqual(["Maya Collins", "Daniel Ross", "Noa Cohen"]));
  await waitFor(() => expect(document.activeElement).toBe(pushButton(box, "Maya Collins")));
  expect(undone).toEqual(["/api/changes/undo-latest"]);
});

test("a held Enter or Space never presses the button the focus moved to: a repeated key does nothing on a row button", async () => {
  renderWidgets({ contacts: three() }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Noa Cohen");

  doneButton(box, "Maya Collins").focus();
  expect(fireEvent.keyDown(doneButton(box, "Maya Collins"), { key: "Enter" })).toBe(true);
  fireEvent.click(doneButton(box, "Maya Collins"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Daniel Ross")));

  for (const key of ["Enter", " "]) {
    expect(fireEvent.keyDown(doneButton(box, "Daniel Ross"), { key, repeat: true })).toBe(false);
    expect(fireEvent.keyDown(pushButton(box, "Daniel Ross"), { key, repeat: true })).toBe(false);
  }
  expect(fireEvent.keyDown(doneButton(box, "Daniel Ross"), { key: "Tab", repeat: true })).toBe(true);
  expect(api.writes).toHaveLength(1);
});

test("Done toasts what it did with Undo, a plain day as well as a time or note, since the row leaves", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5), "Send her the updated resume.")), contact(2, "Daniel Ross", followUp(localMidnight(0), null, false))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Daniel Ross");

  fireEvent.click(doneButton(box, "Daniel Ross"));
  await waitFor(() => expect(rowTitles(box)).toEqual(["Maya Collins"]));
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
  expect(screen.getByText(changeToast({ kind: "done", thing: copy.terms.followUp }) as string)).toBeDefined();

  fireEvent.click(doneButton(box, "Maya Collins"));
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.followUp }) as string)).toBeDefined();
  expect(api.writes).toHaveLength(2);
});

test("after the toast's Undo on a plain day's Done, the row comes back and focus lands on its Done", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(localMidnight(-2), null, false)), contact(2, "Daniel Ross", followUp(localMidnight(-1), null, false))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Daniel Ross");
  const undone = serveUndo();

  doneButton(box, "Maya Collins").focus();
  fireEvent.click(doneButton(box, "Maya Collins"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Daniel Ross")));
  const undo = await screen.findByRole("button", { name: copy.app.undo.button });
  undo.focus();
  fireEvent.click(undo);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Maya Collins", "Daniel Ross"]));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Maya Collins")));
  expect(undone).toHaveLength(1);
});

const dayMenu = (name: string) => screen.findByRole("dialog", { name: words.push.label(name) });

test("Push opens a day menu, and a day pushes the Follow-Up there in one write, keeping its time and note, with no toast", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(localInstantAt("2026-11-26", 15, 45), "Send her the updated resume.")), contact(2, "Daniel Ross", followUp(at(-2)))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Daniel Ross");

  fireEvent.click(pushButton(box, "Maya Collins"));
  const menu = await dayMenu("Maya Collins");
  const day = (name: string) => within(menu).getByRole("option", { name: new RegExp(`^${name}`) });
  expect(within(menu).getAllByRole("option")).toEqual([day(copy.dashboard.days.tomorrow), day(copy.dashboard.days.inDays(3)), day(copy.dashboard.days.chooseDay)]);
  fireEvent.click(day(copy.dashboard.days.tomorrow));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Daniel Ross"]));
  expect(api.writes).toEqual([
    {
      method: "PATCH",
      url: followUpsPath,
      body: { records: [{ type: "contacts", id: testId(1) }], followUp: { at: localInstantAt("2026-11-28", 15, 45), timed: true, note: "Send her the updated resume." } },
    },
  ]);
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();
});

test("Choose Day pushes the Follow-Up to the day entered", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(localMidnight(-1), null, false))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Maya Collins");

  fireEvent.click(pushButton(box, "Maya Collins"));
  const menu = await dayMenu("Maya Collins");
  fireEvent.click(within(menu).getByRole("option", { name: copy.dashboard.days.chooseDay }));
  const day = within(menu).getByLabelText(copy.dashboard.days.day);
  expect((day as HTMLInputElement).value).toBe("2026-11-28");
  fireEvent.change(day, { target: { value: "2026-12-09" } });
  fireEvent.click(within(menu).getByRole("button", { name: copy.dashboard.days.push }));

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(api.writes.map((write) => (write.body as { followUp: unknown }).followUp)).toEqual([{ at: localMidnightOf("2026-12-09"), timed: false, note: null }]);
});

test("Escape closes the day menu with no write and gives focus back to Push", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(at(-5)))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Maya Collins");

  pushButton(box, "Maya Collins").focus();
  fireEvent.click(pushButton(box, "Maya Collins"));
  const menu = await dayMenu("Maya Collins");
  fireEvent.keyDown(menu, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(pushButton(box, "Maya Collins"));
  expect(api.writes).toEqual([]);
});

test("a Push to a day already come keeps the row", async () => {
  renderWidgets({ contacts: [contact(1, "Maya Collins", followUp(localMidnight(-3), null, false))] }, [widget(1)]);
  const box = await region();
  await within(box).findByText("Maya Collins");

  fireEvent.click(pushButton(box, "Maya Collins"));
  const menu = await dayMenu("Maya Collins");
  fireEvent.click(within(menu).getByRole("option", { name: copy.dashboard.days.chooseDay }));
  fireEvent.change(within(menu).getByLabelText(copy.dashboard.days.day), { target: { value: "2026-11-26" } });
  fireEvent.click(within(menu).getByRole("button", { name: copy.dashboard.days.push }));

  await waitFor(() => expect(api.writes).toHaveLength(1));
  await waitFor(() => expect(within(box).getByText(due.overdue(1))).toBeDefined());
  expect(rowTitles(box)).toEqual(["Maya Collins"]);
});
