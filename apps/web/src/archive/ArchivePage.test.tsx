import { applicationType, copy } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { acme, api, backend, bootcamp, elsewhere, openAddress, organization, resetPage, setupApplications } from "../entities/entity-pages-fixtures";

afterEach(resetPage);

const words = copy.records.archive;
const archivedAt = "2026-11-20T09:00:00.000Z";

test("Restore on a type tab takes the record out and offers Undo", async () => {
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, organization(2, "Bootcamp")] });
  await openAddress("/archive/organizations");

  fireEvent.click(await screen.findByRole("button", { name: words.restoreRow("Acme") }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "POST", url: `/api/entities/organizations/${acme.id}/restore`, body: undefined }));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(await screen.findByText(words.none(copy.terms.organization))).toBeDefined();
  expect(screen.queryByRole("link", { name: /Acme/ })).toBeNull();
});

const requested = () => api.fetch.mock.calls.map(([url]) => String(url));

test("a tab requests its list only when it is open", async () => {
  setupApplications([backend, elsewhere], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });

  expect(requested()).toContain("/api/entities/organizations?archived=true");
  expect(requested()).not.toContain("/api/entities/contacts?archived=true");
  expect(requested()).not.toContain(`/api/entities/${applicationType.slug}`);

  const tabs = screen.getByRole("navigation", { name: words.sectionsLabel });
  expect(within(tabs).getAllByRole("link")).toHaveLength(5);
  expect(within(tabs).queryByRole("link", { name: new RegExp(`^${copy.terms.block.title.many}`) })).toBeNull();
  fireEvent.click(within(tabs).getByRole("link", { name: new RegExp(`^${copy.terms.contact.title.many}`) }));

  await screen.findByText(words.none(copy.terms.contact));
  expect(requested()).toContain("/api/entities/contacts?archived=true");
});
