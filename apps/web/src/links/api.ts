import { type ContactOrganizationLink, type ContactOrganizationLinkRow, type LinkCreate, type LinkPatch, type LinkSide, type LinkSideName, linkSides, type Written } from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { useInvalidateEntities } from "../entities/api";
import { useUndoableMutation } from "../undo/undo";

const url = "/api/links/contact-organizations";

export type LinksOf = { contact: string } | { organization: string };

export type NewContactOrganizationLink = Omit<LinkCreate, "roleId"> & LinkPatch;

export function useContactOrganizationLinks(of: LinksOf) {
  const [side, id] = "contact" in of ? (["contact", of.contact] as const) : (["organization", of.organization] as const);
  return useQuery({
    queryKey: [...entitiesKey, "links", "contact-organizations", side, id],
    queryFn: () => apiRequest<ContactOrganizationLinkRow[]>(`${url}?${new URLSearchParams({ [side]: id })}`),
  });
}

function sideBody(name: LinkSideName, side: LinkSide) {
  const { idKey, newKey } = linkSides[name];
  return "id" in side ? { [idKey]: side.id } : { [newKey]: { name: side.name } };
}

export function useCreateContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: ({ contact, organization, roleId }: NewContactOrganizationLink) =>
      apiRequest<Written<ContactOrganizationLink>>(url, {
        method: "POST",
        body: { ...sideBody("contact", contact), ...sideBody("organization", organization), ...(roleId !== undefined && { roleId }) },
      }),
    errorToast: "Couldn't link it.",
    onSuccess: invalidate,
  });
}

export function useUpdateContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LinkPatch }) =>
      apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "PATCH", body: patch }),
    toastLabel: () => null,
    onSuccess: invalidate,
  });
}

export function useRemoveContactOrganizationLink() {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: "Couldn't remove it.",
    onSuccess: invalidate,
  });
}
