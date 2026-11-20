import { contactOrganizationsLink, contactType, type LinkOf, type LinkSideOf, optionLists } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { useEntityList } from "../entities/api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId } from "../option-lists/fake-api";
import { useCreateLink, useLinks, useRemoveLink, useUpdateLink } from "./api";

const link = contactOrganizationsLink;
type Side = LinkSideOf<typeof link>;

const ada = testRecord(1, { name: "Ada" });
const engineer = { id: testId(30), name: "Engineer" };
const acme = testRecord(2, { name: "Acme" });
const globex = testRecord(3, { name: "Globex" });
const adaAtGlobex: LinkOf<Side> = { id: testId(10), contactId: ada.id, organizationId: globex.id, role: engineer };
const adaAtAcme: LinkOf<Side> = { id: testId(11), contactId: ada.id, organizationId: acme.id, role: null };

let api: ReturnType<typeof fakeEntitiesApi>;

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, {});
  api = fakeEntitiesApi({
    records: { contacts: [ada], organizations: [acme, globex] },
    fallback: lists.fetch,
    links: [{ ...adaAtGlobex }, { ...adaAtAcme }],
    roles: [engineer],
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

function useAdaLinks() {
  return {
    links: useLinks(link, { contact: ada.id }),
    contacts: useEntityList(contactType),
    create: useCreateLink(link),
    update: useUpdateLink(link),
    remove: useRemoveLink(link, "Ada"),
  };
}

const titles = (rows: { other: { title: string } }[] | undefined) => rows?.map((row) => row.other.title);

test("a Contact's links carry the Organization on the other side, sorted by its name", async () => {
  const { result } = renderHook(() => useAdaLinks(), { wrapper });

  await waitFor(() => expect(titles(result.current.links.data)).toEqual(["Acme", "Globex"]));
  expect(result.current.links.data?.[1]).toEqual({ ...adaAtGlobex, other: expect.objectContaining({ id: globex.id, title: "Globex", subtitle: null }) });
});

test("an Organization's links carry the Contact on the other side", async () => {
  const { result } = renderHook(() => useLinks(link, { organization: acme.id }), { wrapper });

  await waitFor(() => expect(result.current.data).toEqual([{ ...adaAtAcme, other: expect.objectContaining({ id: ada.id, title: "Ada", subtitle: null }) }]));
});

test("creating a link with a new Contact by name sends it in one request and refreshes links and records", async () => {
  api.links.splice(0);
  const { result } = renderHook(() => ({ ...useAdaLinks(), acmeLinks: useLinks(link, { organization: acme.id }) }), { wrapper });
  await waitFor(() => expect(result.current.acmeLinks.data).toEqual([]));
  await waitFor(() => expect(result.current.contacts.data).toHaveLength(1));

  await act(() => result.current.create.mutateAsync({ body: { contact: { name: "Grace" }, organization: { id: acme.id }, roleId: engineer.id }, name: "Grace" }));

  expect(api.writes).toEqual([
    { method: "POST", url: "/api/links/contact-organizations", body: { newContact: { name: "Grace" }, organizationId: acme.id, roleId: engineer.id } },
  ]);
  await waitFor(() => expect(titles(result.current.acmeLinks.data)).toEqual(["Grace"]));
  await waitFor(() => expect(result.current.contacts.data?.map((record) => record.values.name)).toEqual(["Ada", "Grace"]));
});

test("a new link shows on both sides even when the refetch after it fails", async () => {
  const beta = testRecord(4, { name: "Beta" });
  api.records.organizations?.push(beta);
  const { result } = renderHook(() => ({ ...useAdaLinks(), betaLinks: useLinks(link, { organization: beta.id }) }), { wrapper });
  await waitFor(() => expect(result.current.links.data).toHaveLength(2));
  await waitFor(() => expect(result.current.betaLinks.data).toEqual([]));
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    init?.method === "POST" ? api.fetch(url, init) : Promise.resolve(Response.json({ message: "The server is busy." }, { status: 500 })),
  );

  await act(() => result.current.create.mutateAsync({ body: { contact: { id: ada.id }, organization: { id: beta.id }, roleId: null }, name: "Ada" }));

  await waitFor(() => expect(result.current.links.isError).toBe(true));
  expect(titles(result.current.links.data)).toEqual(["Acme", "Beta", "Globex"]);
  expect(titles(result.current.betaLinks.data)).toEqual(["Ada"]);
});

test("editing a link's role patches it and refreshes the links", async () => {
  const { result } = renderHook(() => useAdaLinks(), { wrapper });
  await waitFor(() => expect(result.current.links.data).toHaveLength(2));

  await act(() => result.current.update.mutateAsync({ id: adaAtAcme.id, patch: { roleId: engineer.id } }));

  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/links/contact-organizations/${adaAtAcme.id}`, body: { roleId: engineer.id } }]);
  await waitFor(() => expect(result.current.links.data?.[0]?.role).toEqual(engineer));
});

test("removing a link deletes it and refreshes the links", async () => {
  const { result } = renderHook(() => useAdaLinks(), { wrapper });
  await waitFor(() => expect(result.current.links.data).toHaveLength(2));

  await act(() => result.current.remove.mutateAsync(adaAtGlobex.id));

  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/links/contact-organizations/${adaAtGlobex.id}`, body: undefined }]);
  await waitFor(() => expect(titles(result.current.links.data)).toEqual(["Acme"]));
});
