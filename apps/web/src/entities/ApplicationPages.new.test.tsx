import { copy } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { testId } from "../option-lists/fake-api";
import {
  api,
  applicationLocation,
  applied,
  bootcamp,
  newApplicationLabel,
  openAddress,
  organizationPicker,
  preinstalled,
  resetPage,
  setupApplications,
  stageShown,
  wishlist,
} from "./entity-pages-fixtures";

beforeEach(() => setupApplications());
afterEach(resetPage);

async function openNewPage() {
  await openAddress("/applications/new");
  await screen.findByRole("heading", { level: 1, name: newApplicationLabel });
}

test("the New page starts in the first open Stage, and Save sends it", async () => {
  await openNewPage();

  await waitFor(() => expect(stageShown()).toBe("Wishlist"));
  fireEvent.click(organizationPicker());
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("heading", { level: 1, name: "Bootcamp" })).toBeDefined();
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: bootcamp.id, stage: wishlist.id });
});

test("the New page asks nothing on leaving when only its starting Stage is set", async () => {
  await openNewPage();
  await waitFor(() => expect(stageShown()).toBe("Wishlist"));

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.terms.application.title.many })).toBeDefined();
});

test("the New page focuses its Organization picker where the device can point, and not on touch, where a ring would show before any tap", async () => {
  await openNewPage();
  await waitFor(() => expect(document.activeElement).toBe(organizationPicker()));
  cleanup();

  const matchMedia = window.matchMedia;
  window.matchMedia = (query: string) => ({ ...matchMedia(query), matches: query === "(any-hover: hover)" ? false : matchMedia(query).matches });
  try {
    await openNewPage();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).not.toBe(organizationPicker());
  } finally {
    window.matchMedia = matchMedia;
  }
});

test("the New page's name slot asks for an Organization, and Save without one says it is needed there, focuses it and sends nothing", async () => {
  await openNewPage();
  expect(organizationPicker().textContent).toBe(copy.terms.organization.title.one);

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("alert")).toBeDefined();
  await waitFor(() => expect(document.activeElement).toBe(organizationPicker()));
  expect(api.writes).toEqual([]);
});

test("the picker creates an Organization from its search, and the draft takes it", async () => {
  await openNewPage();

  fireEvent.click(organizationPicker());
  fireEvent.change(await screen.findByPlaceholderText(copy.common.components.relationPicker.searchOrCreate), { target: { value: "Globex" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.common.components.relationPicker.create(copy.terms.organization.title.one, "Globex") }));

  await waitFor(() => expect(organizationPicker().textContent).toBe("Globex"));
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations", body: { name: "Globex" } }]);
  const created = api.records.organizations?.find((record) => record.values.name === "Globex");
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: created?.id });
});

test("?organization= starts the New page on that Organization", async () => {
  await openAddress(`/applications/new?organization=${bootcamp.id}`);

  await screen.findByRole("heading", { level: 1, name: newApplicationLabel });
  await waitFor(() => expect(organizationPicker().textContent).toBe("Bootcamp"));
  act(() => fireEvent.click(screen.getByRole("button", { name: copy.common.save })));

  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: bootcamp.id });
});

test("?stage= starts the New page in that Stage, and an id that is no Stage starts it in the first open one", async () => {
  await openAddress(`/applications/new?stage=${applied.id}`);
  await waitFor(() => expect(stageShown()).toBe("Applied"));
  cleanup();

  for (const asked of ["bogus", testId(99), applicationLocation.id]) {
    await openAddress(`/applications/new?stage=${asked}`);
    await waitFor(() => expect(stageShown()).toBe("Wishlist"));
    cleanup();
  }
});

test("an id that is no option of an optional choice leaves it empty", async () => {
  await openAddress(`/applications/new?role=${applied.id}`);
  await waitFor(() => expect(stageShown()).toBe("Wishlist"));
  fireEvent.click(organizationPicker());
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
  expect(api.writes.at(-1)?.body).toMatchObject({ role: null });
});

test("a checkbox starts checked only from true in the address", async () => {
  const remote = testCustomField(70, { entityType: "applications", label: "Remote", kind: "checkbox" });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([...structuredClone(preinstalled), remote], api.fetch).fetch);
  const checked = () => screen.getByRole("checkbox", { name: remote.label }).getAttribute("aria-checked");

  await openAddress(`/applications/new?${remote.id}=true`);
  await waitFor(() => expect(checked()).toBe("true"));
  cleanup();

  for (const asked of ["yes", "1", '"true"']) {
    await openAddress(`/applications/new?${remote.id}=${encodeURIComponent(asked)}`);
    await waitFor(() => expect(stageShown()).toBe("Wishlist"));
    expect(checked()).toBe("false");
    cleanup();
  }
});
