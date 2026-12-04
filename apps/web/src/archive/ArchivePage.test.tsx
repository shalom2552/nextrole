import { applicationType, archiveFinishedPath, bulkLimit, copy, emptyEntityValues, type Option } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { acme, api, applied, backend, bootcamp, elsewhere, openAddress, organization, rejected, resetPage, setupApplications, stages, wishlist } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { finishedApplications } from "./finished";

afterEach(resetPage);

const words = copy.records.archive;
const accepted = stages.find((stage) => stage.extras.category === "won") as Option;
const application = (n: number, stage: string | null) => testRecord(n, { ...emptyEntityValues(applicationType), organization: acme.id, stage });
const archivedAt = "2026-11-20T09:00:00.000Z";

test("only live Applications in a won or lost Stage count as finished", () => {
  const won = application(10, accepted.id);
  const lost = application(11, rejected.id);
  const archivedLost = { ...application(12, rejected.id), archivedAt };
  const records = [won, lost, archivedLost, application(13, applied.id), application(14, wishlist.id), application(15, null)];
  expect(finishedApplications(records, stages).map((record) => record.id)).toEqual([won.id, lost.id]);
});

test("Archive all archives every finished Application in one call with one Undo", async () => {
  const finished = Array.from({ length: bulkLimit + 1 }, (_, at) => application(1000 + at, rejected.id));
  setupApplications([backend, ...finished]);
  await openAddress("/archive/finished");

  fireEvent.click(await screen.findByRole("button", { name: words.archiveAll(finished.length) }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "POST", url: archiveFinishedPath, body: undefined }));
  expect(api.writes.filter((write) => write.url.includes("archive"))).toHaveLength(1);
  expect(await screen.findAllByRole("button", { name: copy.common.undo })).toHaveLength(1);
  expect(await screen.findByText(words.noFinished)).toBeDefined();
});

test("Restore on a type tab takes the record out and offers Undo", async () => {
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, organization(2, "Bootcamp")] });
  await openAddress("/archive/organizations");

  fireEvent.click(await screen.findByRole("button", { name: words.restoreRow("Acme") }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "POST", url: `/api/entities/organizations/${acme.id}/restore`, body: undefined }));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(await screen.findByText(words.none(copy.terms.organization))).toBeDefined();
  expect(screen.queryByRole("link", { name: /Acme/ })).toBeNull();
});

test("Archive on a Finished row moves focus to the next row's Archive", async () => {
  const [first, second] = [application(20, rejected.id), application(21, rejected.id)];
  setupApplications([first, second]);
  await openAddress("/archive/finished");

  const buttons = await screen.findAllByRole("button", { name: /^Archive “/ });
  const [press, next] = buttons as [HTMLElement, HTMLElement];
  const nextName = next.getAttribute("aria-label");
  press.focus();
  fireEvent.click(press);

  await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe(nextName));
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
  fireEvent.click(within(tabs).getByRole("link", { name: new RegExp(`^${copy.terms.contact.title.many}`) }));

  await screen.findByText(words.none(copy.terms.contact));
  expect(requested()).toContain("/api/entities/contacts?archived=true");
});
