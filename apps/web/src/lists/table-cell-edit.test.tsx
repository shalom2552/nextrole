import { applicationType, contactType, copy, interactionType, optionLists, stagesList, taskType, type Option } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { testCustomField } from "../custom-fields/fake-api";
import { acme, api, bootcamp, course, employer, haifa, json, openAddress, openList, patchOf, resetPage, serve, setup, telAviv, watchUndo, website } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const desktopWidth = window.innerWidth;

beforeEach(() => setup());
afterEach(() => {
  window.innerWidth = desktopWidth;
  resetPage();
});

const editButton = (label: string, name: string) => screen.getByRole("button", { name: copy.lists.tableEdit.editCell(label, name) });
const toggleButton = (label: string, name: string) => screen.getByRole("button", { name: copy.lists.tableEdit.toggleCell(label, name) });
const queryEditButton = (label: string, name: string) => screen.queryByRole("button", { name: copy.lists.tableEdit.editCell(label, name) });

test("editing a single-option cell picks a new value, saves with PATCH, updates the cell, and returns focus", async () => {
  await openList();
  await screen.findByText("Employer");

  const button = editButton(copy.terms.kind.title.one, "Acme");
  fireEvent.click(button);
  const option = await screen.findByRole("option", { name: "Course" });
  fireEvent.click(option);

  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ kind: course.id })));
  await waitFor(() => expect(screen.queryByRole("option", { name: "Course" })).toBeNull());
  expect(document.activeElement).toBe(editButton(copy.terms.kind.title.one, "Acme"));
  const acmeRow = screen.getByRole("link", { name: "Acme" }).closest("tr") as HTMLElement;
  expect(within(acmeRow).getByText("Course")).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();
});

test("clicking another editable cell while a popover is open switches cleanly and keeps the new popover open", async () => {
  await openList();
  await screen.findByText("Employer");

  const kindButton = editButton(copy.terms.kind.title.one, "Acme");
  const locationButton = editButton(copy.terms.location.title.one, "Acme");
  fireEvent.click(kindButton);
  expect(await screen.findByRole("option", { name: "Course" })).toBeDefined();

  fireEvent.pointerDown(locationButton);
  fireEvent.click(locationButton);
  expect(await screen.findByRole("option", { name: "Haifa" })).toBeDefined();
  await waitFor(() => {
    expect(kindButton.getAttribute("aria-expanded")).toBe("false");
    expect(locationButton.getAttribute("aria-expanded")).toBe("true");
  });
  expect(screen.getByRole("option", { name: "Haifa" })).toBeDefined();
});

test("editing a multi-option cell keeps the menu open across toggles and Edit List opens the list dialog", async () => {
  const stackField = testCustomField(10, { entityType: "organizations", label: "Offices", kind: "list", list: "locations", several: true, showInTable: true });
  setup([testRecord(1, { ...acme.values, [stackField.id]: [telAviv.id] })], {}, [stackField]);

  await openList();
  const acmeRow = (await screen.findByRole("link", { name: "Acme" })).closest("tr") as HTMLElement;
  await within(acmeRow).findAllByText("Tel Aviv");

  fireEvent.click(editButton("Offices", "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Haifa" }));
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [stackField.id]: [telAviv.id, haifa.id] })));
  expect(screen.getByRole("option", { name: "Tel Aviv" })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.optionLists.picker.editList }));
  expect(await screen.findByRole("dialog", { name: copy.terms.location.title.many })).toBeDefined();
});

test("inline text, number, and url cells save on Enter, cancel on Escape, validate errors, and keep URL links clickable", async () => {
  const rating = testCustomField(11, { entityType: "organizations", label: "Rating", kind: "number", min: 1, max: 5, showInTable: true });
  const tagline = testCustomField(12, { entityType: "organizations", label: "Tagline", kind: "text", showInTable: true });
  const summary = testCustomField(13, { entityType: "organizations", label: "Summary", kind: "longText", showInTable: true });
  const verified = testCustomField(14, { entityType: "organizations", label: "Verified", kind: "checkbox", showInTable: true });
  const org = testRecord(1, {
    ...acme.values,
    [rating.id]: 3,
    [tagline.id]: "Fast tools",
    [summary.id]: "Long description",
    [verified.id]: false,
  });
  setup([org, bootcamp], {}, [rating, tagline, summary, verified]);

  await openList();
  await screen.findByText("Fast tools");

  expect(queryEditButton("Summary", "Acme")).toBeNull();
  expect(screen.getByRole("link", { name: "acme.com" }).getAttribute("href")).toBe("https://acme.com");

  fireEvent.click(editButton("Tagline", "Acme"));
  const textInput = screen.getByRole("textbox", { name: "Tagline" }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(textInput);
  fireEvent.change(textInput, { target: { value: "Discarded" } });
  fireEvent.keyDown(textInput, { key: "Escape" });
  expect(screen.queryByRole("textbox", { name: "Tagline" })).toBeNull();
  expect(document.activeElement).toBe(editButton("Tagline", "Acme"));
  expect(api.writes).toEqual([]);

  fireEvent.click(editButton("Rating", "Acme"));
  const numInput = screen.getByRole("textbox", { name: "Rating" }) as HTMLTextAreaElement;
  fireEvent.change(numInput, { target: { value: "9" } });
  fireEvent.keyDown(numInput, { key: "Enter" });
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);

  fireEvent.change(numInput, { target: { value: "5" } });
  fireEvent.keyDown(numInput, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [rating.id]: 5 })));
  await waitFor(() => expect(screen.queryByRole("textbox", { name: "Rating" })).toBeNull());
  expect(document.activeElement).toBe(editButton("Rating", "Acme"));

  fireEvent.click(editButton("Website", "Acme"));
  const urlInput = screen.getByRole("textbox", { name: "Website" }) as HTMLTextAreaElement;
  fireEvent.change(urlInput, { target: { value: "https://new-acme.io" } });
  fireEvent.keyDown(urlInput, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [website.id]: "https://new-acme.io" })));
  expect(await screen.findByRole("link", { name: "new-acme.io" })).toBeDefined();

  const toggle = toggleButton("Verified", "Acme");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(toggle);
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [verified.id]: true })));
  expect(toggleButton("Verified", "Acme").getAttribute("aria-pressed")).toBe("true");
});

test("primary column and read-only cells open the record, while clicking the padding of an editable cell edits it", async () => {
  const summary = testCustomField(13, { entityType: "organizations", label: "Summary", kind: "longText", showInTable: true });
  setup([testRecord(1, { ...acme.values, [summary.id]: "Long description" })], {}, [summary]);

  await openList();
  const kindCell = editButton(copy.terms.kind.title.one, "Acme").closest("td") as HTMLElement;
  fireEvent.click(kindCell);
  expect(await screen.findByRole("option", { name: "Course" })).toBeDefined();
  fireEvent.keyDown(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { key: "Escape" });

  const cellText = await screen.findByText("Long description");
  fireEvent.click(cellText);
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("compound popovers save date and salary values on Enter and discard on Escape", async () => {
  const deadline = testCustomField(15, { entityType: "organizations", label: "Deadline", kind: "date", time: false, showInTable: true });
  const budget = testCustomField(16, { entityType: "organizations", label: "Budget", kind: "salary", showInTable: true });
  setup([testRecord(1, { ...acme.values, [deadline.id]: null, [budget.id]: null })], {}, [deadline, budget]);

  await openList();
  await screen.findByText("Employer");

  fireEvent.click(editButton("Deadline", "Acme"));
  const deadlineDialog = await screen.findByRole("dialog", { name: "Deadline" });
  const dateInput = within(deadlineDialog).getByLabelText("Deadline") as HTMLInputElement;
  fireEvent.change(dateInput, { target: { value: "2026-12-30" } });
  fireEvent.keyDown(dateInput, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [deadline.id]: "2026-12-30" })));

  fireEvent.click(editButton("Budget", "Acme"));
  const budgetDialog = await screen.findByRole("dialog", { name: "Budget" });
  const amountInput = within(budgetDialog).getByLabelText("Budget") as HTMLTextAreaElement;
  await waitFor(() => expect(document.activeElement).toBe(amountInput));
  fireEvent.change(amountInput, { target: { value: "120000" } });
  fireEvent.keyDown(amountInput, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Budget" })).toBeNull());
  expect(api.writes.filter((write) => typeof write.body === "object" && write.body !== null && budget.id in write.body)).toEqual([]);

  fireEvent.click(editButton("Budget", "Acme"));
  const budgetAgain = await screen.findByRole("dialog", { name: "Budget" });
  const amountAgain = within(budgetAgain).getByLabelText("Budget") as HTMLTextAreaElement;
  fireEvent.change(amountAgain, { target: { value: "120000" } });
  fireEvent.keyDown(amountAgain, { key: "Enter" });
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [budget.id]: { amount: 120000, period: "year" } })));
});

test("interactions enforce appliesWhen on direction, keep atLeastOne on links, and allow editing kind and links", async () => {
  const alice = testRecord(50, { name: "Alice", kind: null, email: null, phone: null, notes: null });
  const bob = testRecord(51, { name: "Bob", kind: null, email: null, phone: null, notes: null });
  const message = {
    ...testRecord(60, {
      occurredAt: "2026-12-20T10:00:00.000Z",
      kind: "message",
      direction: "outgoing",
      medium: null,
      contacts: [alice.id],
      applications: [],
      organizations: [],
      notes: null,
    }),
    related: { [alice.id]: { id: alice.id, type: "contacts", title: "Alice", oneLine: "Alice", archived: false } },
  };
  const meeting = {
    ...testRecord(61, {
      occurredAt: "2026-12-19T10:00:00.000Z",
      kind: "meeting",
      direction: "outgoing",
      medium: null,
      contacts: [alice.id],
      applications: [],
      organizations: [],
      notes: null,
    }),
    related: { [alice.id]: { id: alice.id, type: "contacts", title: "Alice", oneLine: "Alice", archived: false } },
  };
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), mediums: [] });
  serve({
    records: { contacts: [alice, bob], interactions: [message, meeting] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
  });

  await openAddress("/interactions");
  const messageTitle = copy.records.interactions.name("message", "outgoing", ["Alice"]);
  const meetingTitle = copy.records.interactions.name("meeting", "outgoing", ["Alice"]);
  await screen.findByRole("link", { name: messageTitle });
  await screen.findByRole("link", { name: meetingTitle });

  expect(queryEditButton(copy.records.interactions.direction, messageTitle)).not.toBeNull();
  expect(queryEditButton(copy.records.interactions.direction, meetingTitle)).toBeNull();

  fireEvent.click(editButton(copy.records.interactions.direction, messageTitle));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.fixed.interactionDirections.incoming }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/${interactionType.slug}/${message.id}`, body: { direction: "incoming" } }));

  const updatedTitle = copy.records.interactions.name("message", "incoming", ["Alice"]);
  await screen.findByRole("link", { name: updatedTitle });
  fireEvent.click(editButton(copy.terms.contact.title.many, updatedTitle));
  expect(screen.queryByRole("button", { name: copy.records.relation.remove("Alice") })).toBeNull();
  fireEvent.click(await screen.findByRole("option", { name: "Bob" }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/${interactionType.slug}/${message.id}`, body: { contacts: [alice.id, bob.id] } }));
  expect(await screen.findByRole("button", { name: copy.records.relation.remove("Alice") })).toBeDefined();
});

test("single relation and task record links can be edited from the table, while computed columns stay read-only", async () => {
  const stageApplied: Option = { id: testId(81), name: "Applied", position: 0, color: testPalette[0]?.id as string, extras: { category: "open" } };
  const stageInterview: Option = { id: testId(82), name: "Interview", position: 1, color: testPalette[1]?.id as string, extras: { category: "open" } };
  const referrer = testCustomField(17, { entityType: "applications", label: "Referrer", kind: "relation", target: "contacts", several: false, showInTable: true });
  const alice = testRecord(50, { name: "Alice", kind: null, email: null, phone: null, notes: null });
  const app = {
    ...testRecord(80, {
      organization: acme.id,
      role: null,
      stage: stageApplied.id,
      applied: "2026-12-20T10:00:00.000Z",
      waiting: "on_me",
      lastContact: null,
      followUp: null,
      notes: null,
      [referrer.id]: null,
    }),
    related: { [acme.id]: { id: acme.id, type: "organizations", title: "Acme", oneLine: "Acme", archived: false } },
  };
  const task = testRecord(90, { title: "Prepare CV", day: null, state: "open", links: [], notes: null });
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    [stagesList.slug]: [stageApplied, stageInterview],
    roles: [],
  });
  serve(
    {
      records: { organizations: [acme], contacts: [alice], applications: [app], tasks: [task] },
      fallback: fakeViewsApi([], lists.fetch).fetch,
    },
    [referrer],
  );

  await openAddress("/applications");
  await screen.findByRole("link", { name: "Acme" });
  expect(queryEditButton(copy.terms.applied.title, "Acme")).toBeNull();
  expect(queryEditButton(copy.terms.waiting.title, "Acme")).toBeNull();
  expect(queryEditButton(copy.terms.lastContact.title, "Acme")).toBeNull();

  fireEvent.click(editButton("Referrer", "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Alice" }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/${applicationType.slug}/${app.id}`, body: { [referrer.id]: alice.id } }));
  expect(await screen.findByText("Alice")).toBeDefined();

  resetPage();
  serve(
    {
      records: { organizations: [acme], contacts: [alice], applications: [app], tasks: [task] },
      fallback: fakeViewsApi([], lists.fetch).fetch,
    },
    [referrer],
  );
  await openAddress("/tasks");
  await screen.findByRole("link", { name: "Prepare CV" });
  fireEvent.click(editButton(copy.records.fields.links, "Prepare CV"));
  fireEvent.click(await screen.findByRole("option", { name: /Alice/ }));
  await waitFor(() =>
    expect(api.writes).toContainEqual({
      method: "PATCH",
      url: `/api/entities/${taskType.slug}/${task.id}`,
      body: { links: [{ type: contactType.slug, id: alice.id }] },
    }),
  );
});

test("an edit that filters the row out or moves its group shows an Undo toast, recovers focus, and Ctrl+Z undoes a quiet edit", async () => {
  const undo = watchUndo();
  await openAddress(`/organizations?filters=${json([{ field: "kind", type: "options", ids: [employer.id] }])}`);
  await screen.findByRole("link", { name: "Acme" });
  expect(screen.queryByRole("link", { name: "Bootcamp" })).toBeNull();

  fireEvent.click(editButton(copy.terms.kind.title.one, "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Acme" })).toBeNull());
  expect(document.activeElement).not.toBe(document.body);
  const undoButton = await screen.findByRole("button", { name: copy.app.undo.button });
  fireEvent.click(undoButton);
  await waitFor(() => expect(undo.undone).toHaveLength(1));

  resetPage();
  const offices = testCustomField(18, { entityType: "organizations", label: "Offices", kind: "list", list: "locations", several: true, showInTable: true });
  setup([testRecord(1, { ...acme.values, [offices.id]: [telAviv.id] })], {}, [offices]);
  const latestUndone: string[] = [];
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/changes/undo-latest") {
      latestUndone.push(url);
      return Response.json({ undone: { id: "latest", label: "undone" } });
    }
    return rest(url, init);
  });
  await openAddress(`/organizations?group=${json(offices.id)}`);
  await screen.findByRole("link", { name: "Acme" });

  fireEvent.click(editButton(copy.terms.location.title.one, "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Haifa" }));
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ location: haifa.id })));
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  await waitFor(() => expect(latestUndone).toHaveLength(1));

  fireEvent.click(editButton("Offices", "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Haifa" }));
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [offices.id]: [telAviv.id, haifa.id] })));
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
});

test("editing a sort column within the same group holds the row's place until reload", async () => {
  setup([testRecord(1, { name: "Acme", kind: employer.id, location: haifa.id, notes: null }), testRecord(2, { name: "Bootcamp", kind: course.id, location: telAviv.id, notes: null })]);

  await openAddress("/organizations?sort=location:asc");
  await screen.findByRole("link", { name: "Acme" });
  const rowNames = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getByRole("link").textContent);
  expect(rowNames()).toEqual(["Acme", "Bootcamp"]);

  fireEvent.click(editButton(copy.terms.location.title.one, "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Tel Aviv" }));
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ location: telAviv.id })));
  expect(rowNames()).toEqual(["Acme", "Bootcamp"]);
});

test("phone lists stay read-only with no cell edit buttons", async () => {
  window.innerWidth = 400;
  await openList();
  await screen.findByRole("link", { name: "Acme" });
  expect(queryEditButton(copy.terms.kind.title.one, "Acme")).toBeNull();
  expect(queryEditButton(copy.terms.location.title.one, "Acme")).toBeNull();
  expect(queryEditButton("Website", "Acme")).toBeNull();
});

test("keyboard Escape restores cell focus, Tab leaves a popover or inline editor, and invalid Tab keeps focus", async () => {
  const rating = testCustomField(11, { entityType: "organizations", label: "Rating", kind: "number", min: 1, max: 5, showInTable: true });
  const tagline = testCustomField(12, { entityType: "organizations", label: "Tagline", kind: "text", showInTable: true });
  setup([testRecord(1, { ...acme.values, [rating.id]: 3, [tagline.id]: "Fast" })], {}, [rating, tagline]);

  await openList();
  await screen.findByText("Fast");

  const kindButton = editButton(copy.terms.kind.title.one, "Acme");
  act(() => kindButton.focus());
  fireEvent.click(kindButton);
  const search = await screen.findByPlaceholderText(copy.optionLists.picker.searchOrCreate);
  fireEvent.keyDown(search, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("option", { name: "Employer" })).toBeNull());
  expect(document.activeElement).toBe(editButton(copy.terms.kind.title.one, "Acme"));

  fireEvent.click(editButton(copy.terms.kind.title.one, "Acme"));
  const editListButton = await screen.findByRole("button", { name: copy.optionLists.picker.editList });
  act(() => editListButton.focus());
  fireEvent.keyDown(editListButton, { key: "Tab" });
  await waitFor(() => expect(screen.queryByRole("option", { name: "Employer" })).toBeNull());
  expect(document.activeElement).toBe(editButton(copy.terms.location.title.one, "Acme"));

  const ratingButton = editButton("Rating", "Acme");
  fireEvent.click(ratingButton);
  const ratingInput = screen.getByRole("textbox", { name: "Rating" });
  fireEvent.change(ratingInput, { target: { value: "9" } });
  fireEvent.keyDown(ratingInput, { key: "Tab" });
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(document.activeElement).toBe(ratingInput);
  fireEvent.change(ratingInput, { target: { value: "4" } });
  fireEvent.keyDown(ratingInput, { key: "Tab" });
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [rating.id]: 4 })));
  await waitFor(() => expect(screen.queryByRole("textbox", { name: "Rating" })).toBeNull());
  expect(document.activeElement).toBe(editButton("Tagline", "Acme"));
});

test("editing a task due cell renders flat without a nested card or repeat popover, and Escape reverts Repeat before closing Due", async () => {
  const task = testRecord(91, { title: "Prepare CV", day: null, state: "open", links: [], notes: null });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { tasks: [task] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
  });

  await openAddress("/tasks");
  await screen.findByRole("link", { name: "Prepare CV" });

  fireEvent.click(editButton(copy.records.tasks.day, "Prepare CV"));
  const dueDialog = await screen.findByRole("dialog", { name: copy.records.tasks.day });
  expect(within(dueDialog).queryByRole("region", { name: copy.records.tasks.day })).toBeNull();

  fireEvent.click(within(dueDialog).getByRole("switch", { name: copy.records.tasks.day }));
  await waitFor(() => expect(api.writes).toHaveLength(1));

  const repeatButton = await within(dueDialog).findByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) });
  fireEvent.click(repeatButton);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  const repeatWell = within(dueDialog).getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(repeatWell).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  fireEvent.keyDown(within(repeatWell).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }), { key: "Escape" });

  await waitFor(() => expect(within(dueDialog).queryByRole("group", { name: copy.records.notes.repeat })).toBeNull());
  expect(screen.getByRole("dialog", { name: copy.records.tasks.day })).toBeDefined();
  expect(document.activeElement).toBe(repeatButton);
  expect(api.writes).toHaveLength(1);

  fireEvent.click(repeatButton);
  const repeatAgain = within(dueDialog).getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(repeatAgain).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  fireEvent.click(repeatButton);
  await waitFor(() => expect(api.writes).toHaveLength(2));
  expect(api.writes[1]).toMatchObject({ method: "PATCH", url: `/api/entities/${taskType.slug}/${task.id}`, body: { day: expect.objectContaining({ repeat: "daily" }) } });

  fireEvent.click(repeatButton);
  fireEvent.click(within(within(dueDialog).getByRole("group", { name: copy.records.notes.repeat })).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  act(() => dueDialog.focus());
  fireEvent.keyDown(dueDialog, { key: "Escape" });
  await waitFor(() => expect(within(dueDialog).queryByRole("group", { name: copy.records.notes.repeat })).toBeNull());
  expect(screen.getByRole("dialog", { name: copy.records.tasks.day })).toBeDefined();
  expect(api.writes).toHaveLength(2);

  fireEvent.keyDown(repeatButton, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.records.tasks.day })).toBeNull());
});

const rowOf = (name: string) => screen.getByRole("link", { name }).closest("tr") as HTMLElement;
const cellBox = () => screen.getByRole("textbox", { name: "Website" }) as HTMLTextAreaElement;

function answerWrites() {
  const answers: ((fails: boolean) => void)[] = [];
  const through = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return through(url, init);
    const fails = await new Promise<boolean>((resolve) => answers.push(resolve));
    return fails ? Response.json({ message: "The server is down." }, { status: 500 }) : through(url, init);
  });
  return async (fails: boolean) => {
    await waitFor(() => expect(answers.length).toBeGreaterThan(0));
    await act(async () => answers.shift()?.(fails));
  };
}

test("text typed in a cell is saved when the browser goes Back to another page", async () => {
  await openAddress("/contacts");
  fireEvent.click((await screen.findAllByRole("link", { name: copy.terms.organization.title.many }))[0] as HTMLElement);
  await screen.findByRole("link", { name: "Acme" });
  fireEvent.click(editButton("Website", "Acme"));
  fireEvent.change(cellBox(), { target: { value: "https://typed.io" } });

  act(() => window.history.back());

  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [website.id]: "https://typed.io" })));
  await waitFor(() => expect(window.location.pathname).toBe("/contacts"));
});

test("a cell left for another shows its new text before the server answers; a failed save takes it back, says so, and the text returns with the box", async () => {
  await openList();
  await screen.findByText("Employer");
  const answer = answerWrites();
  fireEvent.click(editButton("Website", "Acme"));
  fireEvent.change(cellBox(), { target: { value: "https://typed.io" } });
  act(() => cellBox().blur());
  fireEvent.click(editButton("Website", "Bootcamp"));

  expect(await within(rowOf("Acme")).findByRole("link", { name: "typed.io" })).toBeDefined();
  await answer(true);

  await screen.findAllByText(`${copy.lists.tableEdit.saveError("Website", "Acme")} The server is down.`);
  expect(within(rowOf("Acme")).getByRole("link", { name: "acme.com" })).toBeDefined();
  expect(within(rowOf("Bootcamp")).getByRole("textbox", { name: "Website" })).toBeDefined();
  fireEvent.keyDown(cellBox(), { key: "Escape" });
  fireEvent.click(editButton("Website", "Acme"));
  expect(cellBox().value).toBe("https://typed.io");

  fireEvent.keyDown(cellBox(), { key: "Escape" });
  fireEvent.click(editButton("Website", "Acme"));
  expect(cellBox().value).toBe("https://acme.com");
});

test("letters typed while a cell saves stay in the box for the next save", async () => {
  await openList();
  await screen.findByText("Employer");
  const answer = answerWrites();
  fireEvent.click(editButton("Website", "Acme"));
  fireEvent.change(cellBox(), { target: { value: "https://typed.io" } });
  fireEvent.keyDown(cellBox(), { key: "Enter" });
  fireEvent.change(cellBox(), { target: { value: "https://typed.io/more" } });
  await answer(false);
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [website.id]: "https://typed.io" })));

  expect(cellBox().value).toBe("https://typed.io/more");
  fireEvent.keyDown(cellBox(), { key: "Enter" });
  await answer(false);
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [website.id]: "https://typed.io/more" })));
  await waitFor(() => expect(document.activeElement).toBe(editButton("Website", "Acme")));
});

test("an edit that moves the row to another group keeps its picker open; closing it moves the row and leaves focus on the cell", async () => {
  const offices = testCustomField(18, { entityType: "organizations", label: "Offices", kind: "list", list: "locations", several: true, showInTable: true });
  setup([testRecord(1, { ...acme.values, [offices.id]: [telAviv.id] }), testRecord(2, { ...bootcamp.values, [offices.id]: [haifa.id] })], {}, [offices]);
  await openAddress(`/organizations?group=${json(offices.id)}`);
  await screen.findByRole("link", { name: "Acme" });

  fireEvent.click(editButton("Offices", "Acme"));
  fireEvent.click(await screen.findByRole("option", { name: "Tel Aviv" }));
  await waitFor(() => expect(api.writes).toHaveLength(1));
  fireEvent.click(screen.getByRole("option", { name: "Haifa" }));
  await waitFor(() => expect(api.writes).toContainEqual(patchOf({ [offices.id]: [haifa.id] })));
  expect(screen.getByRole("rowheader", { name: /Tel Aviv/ })).toBeDefined();

  fireEvent.keyDown(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("rowheader", { name: /Tel Aviv/ })).toBeNull());
  expect(document.activeElement).toBe(editButton("Offices", "Acme"));
});

test("Ctrl+click and a middle click on a cell open the record in a new tab and edit nothing", async () => {
  await openList();
  await screen.findByText("Employer");
  const opened = vi.spyOn(window, "open").mockReturnValue(null);
  onTestFinished(() => opened.mockRestore());

  fireEvent.click(editButton("Website", "Acme"), { ctrlKey: true });
  fireEvent(editButton("Website", "Acme"), new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));

  expect(opened.mock.calls.map(([to]) => to)).toEqual([`/organizations/${acme.id}`, `/organizations/${acme.id}`]);
  expect(screen.queryByRole("textbox", { name: "Website" })).toBeNull();
});

test("records picked for a bulk archive stay picked when it fails", async () => {
  await openList();
  await screen.findByText("Employer");
  const through = globalThis.fetch;
  let fail = () => {};
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    url.endsWith("/organizations/archive")
      ? new Promise<Response>((resolve) => {
          fail = () => resolve(Response.json({ message: "The server is down." }, { status: 500 }));
        })
      : through(url, init),
  );
  fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }));
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.bulk.archive }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Acme" })).toBeNull());

  await act(async () => fail());

  await screen.findByRole("link", { name: "Acme" });
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Bootcamp") }).getAttribute("aria-checked")).toBe("false");
});
