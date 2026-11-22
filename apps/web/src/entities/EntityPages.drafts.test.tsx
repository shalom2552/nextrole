import { copy } from "@nextrole/shared";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeCustomFieldsApi } from "../custom-fields/fake-api";
import {
  acme,
  api,
  bootcamp,
  box,
  changeStored,
  closePage,
  copyKey,
  hidePage,
  hold,
  keptByAnotherPage,
  linkedinPage,
  listLink,
  nameLabel,
  neverAnswerSaves,
  openAcme,
  openAcmeFromList,
  organizationsTitle,
  patchOf,
  reopen,
  resetPage,
  serveAgain,
  setup,
  typeInto,
  website,
} from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

beforeEach(() => setup());
afterEach(resetPage);

const enter = (name: string) => fireEvent.keyDown(box(name), { key: "Enter" });
const discardPrompt = () => screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });

async function leaveForList() {
  fireEvent.click(listLink());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
}

test("a value typed as the app went to the background comes back after the phone closed the page, and saves", async () => {
  await openAcme();
  neverAnswerSaves();
  typeInto("Website", "https://acme.io");
  hidePage();
  await closePage();

  serveAgain();
  reopen();

  await waitFor(() => expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]));
  await waitFor(() => expect(localStorage.length).toBe(0));
});

test("notes typed as the app went to the background come back after the phone closed the page, and save", async () => {
  await openAcme();
  neverAnswerSaves();
  const editor = (screen.getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor }).editor;
  act(() => {
    editor.commands.focus();
    editor.commands.insertContent("Met Dana");
  });
  hidePage();
  await closePage();

  serveAgain();
  reopen();

  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana" }] }] };
  await waitFor(() => expect(api.writes).toEqual([patchOf({ notes: doc })]));
  expect((await screen.findByRole("textbox", { name: copy.terms.notes.title })).textContent).toBe("Met Dana");
});

test("a page shown again drops the copy it kept while hidden, as its field still holds the value", async () => {
  await openAcme();
  neverAnswerSaves();
  typeInto("Website", "https://acme.io");
  hidePage();
  expect(localStorage.length).toBe(1);

  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

  expect(localStorage.length).toBe(0);
  expect(box("Website").value).toBe("https://acme.io");
});

test("leaving a record, or saving its value, leaves alone a copy another page kept", async () => {
  await openAcme();
  keptByAnotherPage("name", "Acme Labs", "Acme");

  typeInto(nameLabel, "Acme Co");
  enter(nameLabel);
  await waitFor(() => expect(api.writes).toHaveLength(1));
  await leaveForList();

  expect(localStorage.getItem(copyKey("name"))).not.toBeNull();
});

async function reopenOverChangedName(open = openAcme) {
  await open();
  neverAnswerSaves();
  typeInto(nameLabel, "Acme Labs");
  hidePage();
  await closePage();
  changeStored({ name: "Acme Inc" });
  serveAgain();
  reopen();
  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
}

test("a value kept from a closed page whose value changed elsewhere since shows unsaved with why, and sends nothing", async () => {
  await reopenOverChangedName();

  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a kept value whose value changed since is not saved by hiding the app, blur, leaving or Back: each asks and sends nothing", async () => {
  await reopenOverChangedName(openAcmeFromList);

  hidePage();
  act(() => box(nameLabel).focus());
  act(() => box(nameLabel).blur());
  fireEvent.click(listLink());
  const prompt = await discardPrompt();
  expect(api.writes).toEqual([]);
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(screen.getByRole("alert")).toBeDefined();

  act(() => box(nameLabel).focus());
  act(() => window.history.back());

  expect(await discardPrompt()).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a kept value whose value changed since stays unsaved when the phone closes the page again", async () => {
  await reopenOverChangedName();
  hidePage();
  await closePage();

  reopen();

  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a kept value whose value changed since saves on Enter, and leaving then asks nothing", async () => {
  await reopenOverChangedName();

  act(() => box(nameLabel).focus());
  enter(nameLabel);
  await waitFor(() => expect(api.writes).toEqual([patchOf({ name: "Acme Labs" })]));

  await leaveForList();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("editing a kept value whose value changed since is the user's word: blur then saves it", async () => {
  await reopenOverChangedName();

  typeInto(nameLabel, "Acme Labs Ltd");
  expect(screen.queryByRole("alert")).toBeNull();
  act(() => box(nameLabel).blur());

  await waitFor(() => expect(api.writes).toEqual([patchOf({ name: "Acme Labs Ltd" })]));
});

test("Escape on a kept value whose value changed since shows the newer value, and leaving then asks nothing", async () => {
  await reopenOverChangedName();
  act(() => box(nameLabel).focus());

  fireEvent.keyDown(box(nameLabel), { key: "Escape" });
  act(() => box(nameLabel).blur());

  expect(box(nameLabel).value).toBe("Acme Inc");
  expect(screen.queryByRole("alert")).toBeNull();
  await leaveForList();
  expect(api.writes).toEqual([]);
  expect(localStorage.length).toBe(0);
});

test("a kept value is compared with the record as read again, not as cached, so it is not saved over a newer value", async () => {
  await openAcme();
  changeStored({ name: "Acme Inc" });
  await leaveForList();
  keptByAnotherPage("name", "Acme Labs", "Acme");

  fireEvent.click(await screen.findByRole("link", { name: "Acme Inc" }));

  await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(api.writes).toEqual([]);
});

function holdRecordReads() {
  const served = globalThis.fetch;
  const held = hold();
  const state = { read: false, release: held.release };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== `/api/entities/organizations/${acme.id}` || init?.method !== "GET") return served(url, init);
    await held.promise;
    const response = await served(url, init);
    state.read = true;
    return response;
  });
  return state;
}

async function reopenFromListOverKeptName() {
  await openAcme();
  changeStored({ name: "Acme Inc" });
  fireEvent.click(listLink());
  await screen.findByRole("link", { name: "Acme Inc" });
  keptByAnotherPage("name", "Acme Labs", "Acme");
  serveAgain();
  const reads = holdRecordReads();
  fireEvent.click(screen.getByRole("link", { name: "Acme Inc" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  return reads;
}

test("a kept value waits for the record read afresh, not for a save's answer put in the cache before it", async () => {
  const reads = await reopenFromListOverKeptName();
  typeInto("Website", "https://acme.io");
  enter("Website");
  await waitFor(() => expect(api.writes).toHaveLength(1));
  await act(async () => {});
  expect(api.writes).toHaveLength(1);

  reads.release();
  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]);
});

test("a value typed and saved before the record's read lands is the user's word: a copy kept from a closed page does not come back over it", async () => {
  const reads = await reopenFromListOverKeptName();
  typeInto(nameLabel, "Acme Two");
  enter(nameLabel);
  await waitFor(() => expect(api.writes).toHaveLength(1));

  reads.release();
  await waitFor(() => expect(reads.read).toBe(true));
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(box(nameLabel).value).toBe("Acme Two");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(localStorage.length).toBe(0);
  await leaveForList();
  expect(api.writes).toEqual([patchOf({ name: "Acme Two" })]);
});

test("notes kept from a closed page that the server saved, read back with their keys in its order, are no change", async () => {
  const typed = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana", marks: [{ type: "bold" }] }] }] };
  const stored = { content: [{ content: [{ text: "Met Dana", type: "text", marks: [{ type: "bold" }] }], type: "paragraph" }], type: "doc" };
  setup([testRecord(1, { ...acme.values, notes: stored }), bootcamp]);
  keptByAnotherPage("notes", typed, null, "richText");

  await openAcme();
  await waitFor(() => expect(localStorage.length).toBe(0));

  expect(screen.queryByRole("alert")).toBeNull();
  await leaveForList();
  expect(api.writes).toEqual([]);
});

test("a value kept while its field was of another type is not brought back into the new control", async () => {
  await openAcme();
  neverAnswerSaves();
  typeInto("Website", "https://acme.io");
  hidePage();
  await closePage();
  const recordReads = () => api.fetch.mock.calls.filter(([url, init]) => url === `/api/entities/organizations/${acme.id}` && init?.method === "GET").length;
  const readsBefore = recordReads();

  vi.stubGlobal("fetch", fakeCustomFieldsApi([{ ...website, kind: "text" }, linkedinPage], api.fetch).fetch);
  reopen();
  await screen.findByRole("textbox", { name: "Website" });
  await waitFor(() => expect(recordReads()).toBeGreaterThan(readsBefore));
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(box("Website").value).toBe("https://acme.com");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.writes).toEqual([]);
});

test("a save whose answer was lost, of a value the server stored cleaned, settles once the record is read again", async () => {
  await openAcme();
  const all = fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return all(url, init);
    await all(url, init);
    changeStored({ name: "Acme Labs" });
    throw new TypeError("Failed to fetch");
  });
  typeInto(nameLabel, "Acme Labs ");
  enter(nameLabel);
  await screen.findByRole("alert");

  focusManager.setFocused(false);
  act(() => focusManager.setFocused(true));

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(api.writes).toEqual([patchOf({ name: "Acme Labs " })]);
});

async function failOffline() {
  await openAcme();
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => onlineManager.setOnline(false));
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  typeInto("Website", "https://acme.io");
  enter("Website");
  const offline = (await screen.findByRole("alert")).textContent;
  return {
    offline,
    goOnline: () => {
      onLine.mockRestore();
      serveAgain();
      act(() => onlineManager.setOnline(true));
    },
  };
}

test("a value that failed to save offline saves by itself once the app is back online and the record read again", async () => {
  const { goOnline } = await failOffline();

  goOnline();

  await waitFor(() => expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("a value that failed to save offline is not sent on reconnect over a change made meanwhile", async () => {
  const { offline, goOnline } = await failOffline();
  changeStored({ [website.id]: "https://acme.org" });

  goOnline();

  await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(offline));
  expect(api.writes).toEqual([]);
  act(() => box("Website").focus());
  expect(box("Website").value).toBe("https://acme.io");
});
