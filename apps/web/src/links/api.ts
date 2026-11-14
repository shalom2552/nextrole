import type { ContactOrganizationLink, ContactOrganizationLinkRow, LinkCreate, LinkPatch, LinkSide, Written } from "@jobtracker/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { useUndoableMutation } from "../undo/undo";

const url = "/api/links/contact-organizations";

export type LinksOf = { contact: string } | { organization: string };

export type NewContactOrganizationLink = Omit<LinkCreate, "roleId"> & LinkPatch;

// Under the entities key, so entity writes (a delete cascades to links) and undo refresh it too.
export function useContactOrganizationLinks(of: LinksOf) {
  const [side, id] = "contact" in of ? (["contact", of.contact] as const) : (["organization", of.organization] as const);
  return useQuery({
    queryKey: ["entities", "links", "contact-organizations", side, id],
    queryFn: () => apiRequest<ContactOrganizationLinkRow[]>(`${url}?${new URLSearchParams({ [side]: id })}`),
  });
}

// Every entity query refetches: an inline create adds a record, and record pages show their links.
function useInvalidateEntities() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["entities"] });
}

function sideBody(name: "contact" | "organization", side: LinkSide) {
  const prefix = name === "contact" ? "Contact" : "Organization";
  return "id" in side ? { [`${name}Id`]: side.id } : { [`new${prefix}`]: { name: side.name } };
}

export function useCreateContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: ({ contact, organization, roleId }: NewContactOrganizationLink) =>
      apiRequest<Written<ContactOrganizationLink>>(url, {
        method: "POST",
        body: { ...sideBody("contact", contact), ...sideBody("organization", organization), ...(roleId !== undefined && { roleId }) },
      }),
    onSuccess: invalidate,
  });
}

export function useUpdateContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LinkPatch }) =>
      apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "PATCH", body: patch }),
    onSuccess: invalidate,
  });
}

export function useRemoveContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "DELETE" }),
    undoable: true,
    onSuccess: invalidate,
  });
}
