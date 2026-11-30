import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { copy, emptyProfile, locationsList, type Option, parseProfilePatch, type Profile, profileFields, rolesList } from "@nextrole/shared";
import { App } from "../App";
import { answerEmpty } from "../notifications/fake-api";
import { fakeOptionListsApi, testId } from "../option-lists/fake-api";
import { profilePath } from "./api";

const labels = copy.app.settings.profile;

const option = (n: number, name: string, position: number): Option => ({ id: testId(n), name, position, color: "", extras: {} });

function fakeApi(start: Partial<Profile> = {}) {
  const profile: Profile = { ...emptyProfile, ...start };
  const patches: unknown[] = [];
  const lists = fakeOptionListsApi([rolesList, locationsList], {
    roles: [option(1, "Painter", 0), option(2, "Welder", 1)],
    locations: [option(3, "Lisbon", 0), option(4, "Oslo", 1)],
  });
  let changes = 0;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === profilePath && method === "GET") return Response.json(profile);
    if (url === profilePath && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      patches.push(patch);
      Object.assign(profile, patch);
      return Response.json({ data: profile, change: { id: `p${++changes}`, label: "changed" } });
    }
    if (url.startsWith("/api/option-lists") || url === "/api/settings") return lists.fetch(url, init);
    return answerEmpty(url);
  });
  return { fetch, patches, lists };
}

let api: ReturnType<typeof fakeApi>;

function stub(start?: Partial<Profile>) {
  api = fakeApi(start);
  vi.stubGlobal("fetch", api.fetch);
}

beforeEach(() => stub());

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

async function openProfile() {
  window.history.replaceState(null, "", "/settings/profile");
  render(<App />);
  return screen.findByRole("region", { name: labels.aboutYou });
}

test("the Profile says it is loading to a screen reader", async () => {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === profilePath ? new Promise(() => {}) : api.fetch(url, init)));
  window.history.replaceState(null, "", "/settings/profile");
  render(<App />);

  expect(await within(await screen.findByRole("main")).findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
});

test("the Profile holds every field once, in About You, Links and What You’re Looking For", async () => {
  await openProfile();

  const groups = [labels.aboutYou, labels.links, labels.lookingFor].map((name) => screen.getByRole("region", { name }));
  const shown = groups.flatMap((group) => [...group.querySelectorAll("[data-setting-row] [data-slot=field-label]")].map((label) => label.textContent));
  expect(shown.toSorted()).toEqual([...profileFields.map((field) => field.label), labels.currency].toSorted());
  expect(new Set(shown).size).toBe(shown.length);
});

test("a text value saves once when its box is left", async () => {
  await openProfile();

  const box = screen.getByRole("textbox", { name: labels.fullName }) as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Ada Lovelace" } });
  expect(api.patches).toEqual([]);
  fireEvent.blur(box);

  await waitFor(() => expect(api.patches).toEqual([{ fullName: "Ada Lovelace" }]));
  expect(box.value).toBe("Ada Lovelace");
});

test("an email the server would refuse shows its reason at the field and is not sent", async () => {
  await openProfile();

  const box = screen.getByRole("textbox", { name: labels.email });
  box.focus();
  fireEvent.change(box, { target: { value: "not an address" } });
  fireEvent.blur(box);

  const reason = parseProfilePatch({ email: "not an address" });
  expect(reason.ok).toBe(false);
  const shown = await within(box.closest("[data-setting-row]") as HTMLElement).findByRole("alert");
  expect(shown.textContent).toBe(reason.ok ? "" : reason.errors.email);
  expect(box.getAttribute("aria-invalid")).toBe("true");
  expect(api.patches).toEqual([]);
});

test("Target Roles saves each pick at once, and a Role added from the picker is picked", async () => {
  await openProfile();

  fireEvent.click(screen.getByRole("combobox", { name: labels.targetRoles }));
  fireEvent.click(await screen.findByRole("option", { name: "Painter" }));
  await waitFor(() => expect(api.patches).toEqual([{ targetRoles: [testId(1)] }]));

  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "Glazier" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.picker.create("Glazier") }));

  await waitFor(() => expect(api.patches).toHaveLength(2));
  const added = api.lists.lists.roles?.find((role) => role.name === "Glazier");
  expect(api.patches[1]).toEqual({ targetRoles: [testId(1), added?.id] });
  expect(screen.getByRole("combobox", { name: labels.targetRoles }).textContent).toContain("Glazier");
});

test("a salary is a yearly amount, saved as a number when its box is left", async () => {
  await openProfile();

  const box = screen.getByLabelText(labels.salaryMinimum);
  expect(within(box.closest("[data-setting-row]") as HTMLElement).getByText(copy.optionLists.fixed.salaryPeriods.sentence.year)).toBeDefined();
  box.focus();
  fireEvent.change(box, { target: { value: "85000" } });
  fireEvent.blur(box);

  await waitFor(() => expect(api.patches).toEqual([{ salaryMinimum: 85000 }]));
});

test("Currency is chosen from a searchable menu of codes with their names, and None clears it", async () => {
  await openProfile();

  fireEvent.click(screen.getByRole("combobox", { name: labels.currency }));
  fireEvent.change(await screen.findByPlaceholderText(copy.common.search), { target: { value: "euro" } });
  fireEvent.click(await screen.findByRole("option", { name: /^EUR/ }));
  await waitFor(() => expect(api.patches).toEqual([{ currency: "EUR" }]));
  expect(screen.getByRole("combobox", { name: labels.currency }).textContent).toBe("EUR");

  fireEvent.click(screen.getByRole("combobox", { name: labels.currency }));
  fireEvent.click(await screen.findByRole("option", { name: copy.common.none }));
  await waitFor(() => expect(api.patches).toEqual([{ currency: "EUR" }, { currency: null }]));
});

test("Available From saves the day when its box is left, and the Elevator Pitch keeps its lines", async () => {
  await openProfile();

  const day = screen.getByLabelText(labels.availableFrom);
  day.focus();
  fireEvent.change(day, { target: { value: "2027-01-15" } });
  fireEvent.blur(day);
  await waitFor(() => expect(api.patches).toEqual([{ availableFrom: "2027-01-15" }]));

  const pitch = screen.getByRole("textbox", { name: labels.pitch });
  pitch.focus();
  fireEvent.change(pitch, { target: { value: "First line\nSecond line" } });
  fireEvent.keyDown(pitch, { key: "Enter" });
  expect(api.patches).toHaveLength(1);
  fireEvent.blur(pitch);
  await waitFor(() => expect(api.patches).toEqual([{ availableFrom: "2027-01-15" }, { pitch: "First line\nSecond line" }]));
});

test("a text value is sent as the server will keep it", async () => {
  await openProfile();

  const box = screen.getByRole("textbox", { name: labels.fullName });
  box.focus();
  fireEvent.change(box, { target: { value: "  Ada Lovelace  " } });
  fireEvent.blur(box);

  await waitFor(() => expect(api.patches).toEqual([{ fullName: "Ada Lovelace" }]));
});

test("a currency the browser has no name for shows its code once", async () => {
  const Real = Intl.DisplayNames;
  class Unnamed extends Real {
    override of(code: string) {
      return code === "XCG" ? (this.resolvedOptions().fallback === "none" ? undefined : code) : super.of(code);
    }
  }
  const swap = (to: typeof Real) => Object.defineProperty(Intl, "DisplayNames", { value: to, configurable: true, writable: true });
  swap(Unnamed);
  try {
    await openProfile();

    fireEvent.click(screen.getByRole("combobox", { name: labels.currency }));
    fireEvent.change(await screen.findByPlaceholderText(copy.common.search), { target: { value: "XCG" } });

    expect((await screen.findByRole("option", { name: /^XCG/ })).textContent).toBe("XCG");
  } finally {
    swap(Real);
  }
});

test("Tab from a website into its own Open button saves it first, and the button opens the saved address", async () => {
  stub({ website: "https://old.example.com" });
  await openProfile();

  const box = screen.getByRole("textbox", { name: labels.website });
  box.focus();
  fireEvent.change(box, { target: { value: "https://new.example.com" } });
  const open = screen.getByRole("link", { name: copy.records.fields.openLink(labels.website) });
  expect(open.getAttribute("href")).toBe("https://old.example.com");
  fireEvent.blur(box, { relatedTarget: open });
  open.focus();

  await waitFor(() => expect(api.patches).toEqual([{ website: "https://new.example.com" }]));
  await waitFor(() => expect(screen.getByRole("link", { name: copy.records.fields.openLink(labels.website) }).getAttribute("href")).toBe("https://new.example.com"));
});

test("a salary in part units is refused at the field and not sent", async () => {
  await openProfile();

  const box = screen.getByLabelText(labels.salaryMinimum);
  expect(box.getAttribute("inputmode")).toBe("numeric");
  box.focus();
  fireEvent.change(box, { target: { value: "85000.5" } });
  fireEvent.blur(box);

  const reason = parseProfilePatch({ salaryMinimum: 85000.5 });
  expect(reason.ok).toBe(false);
  expect((await within(box.closest("[data-setting-row]") as HTMLElement).findByRole("alert")).textContent).toBe(reason.ok ? "" : reason.errors.salaryMinimum);
  expect(api.patches).toEqual([]);
});

test("a salary reads with its digits grouped until it is edited", async () => {
  stub({ salaryMinimum: 85000 });
  await openProfile();

  const box = screen.getByLabelText(labels.salaryMinimum) as HTMLInputElement;
  expect(box.value).toBe((85000).toLocaleString());
  fireEvent.focus(box);
  expect(box.value).toBe("85000");
});

test("Target Roles and Target Locations sit under their label, so their picks get the whole row", async () => {
  await openProfile();

  for (const name of [labels.targetRoles, labels.targetLocations]) {
    const control = screen.getByRole("combobox", { name }).closest("[data-setting-control]") as HTMLElement;
    expect(control.className.split(" ")).toContain("basis-full");
  }
});
