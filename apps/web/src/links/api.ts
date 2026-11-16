import {
  type ContactOrganizationLink,
  type ContactOrganizationLinkRow,
  type ContactOrganizationLinkWithSides,
  type LinkCreate,
  type LinkPatch,
  type LinkSide,
  type LinkSideName,
  linkOrder,
  linkRowOn,
  linkSides,
  type Written,
} from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { dropRow, patchRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { entityWrites } from "../entities/api";
import { useUndoableMutation } from "../undo/undo";

const url = "/api/links/contact-organizations";

export type LinksOf = { contact: string } | { organization: string };

export type NewContactOrganizationLink = Omit<LinkCreate, "roleId"> & LinkPatch;

const linksKey = [...entitiesKey, "links", "contact-organizations"];

const sideKey = (side: LinkSideName, id: string) => [...linksKey, side, id];

export function useContactOrganizationLinks(of: LinksOf) {
  const [side, id] = "contact" in of ? (["contact", of.contact] as const) : (["organization", of.organization] as const);
  return useQuery({
    queryKey: sideKey(side, id),
    queryFn: () => apiRequest<ContactOrganizationLinkRow[]>(`${url}?${new URLSearchParams({ [side]: id })}`),
  });
}

function sideBody(name: LinkSideName, side: LinkSide) {
  const { idKey, newKey } = linkSides[name];
  return "id" in side ? { [idKey]: side.id } : { [newKey]: { name: side.name } };
}

export function useCreateContactOrganizationLink() {
  return useUndoableMutation({
    mutationFn: ({ contact, organization, roleId }: NewContactOrganizationLink) =>
      apiRequest<Written<ContactOrganizationLinkWithSides>>(url, {
        method: "POST",
        body: { ...sideBody("contact", contact), ...sideBody("organization", organization), ...(roleId !== undefined && { roleId }) },
      }),
    errorToast: "Couldn't link it.",
    cache: (queryClient, link) => {
      for (const side of ["contact", "organization"] as const) {
        putRow(queryClient, sideKey(side, link[linkSides[side].idKey]), linkRowOn(side, link), linkOrder);
      }
    },
    refetch: entityWrites,
  });
}

export function useUpdateContactOrganizationLink() {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LinkPatch }) =>
      apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: (queryClient, link) => patchRow(queryClient, linksKey, link),
    refetch: entityWrites,
  });
}

export function useRemoveContactOrganizationLink() {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<ContactOrganizationLink>>(`${url}/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: "Couldn't remove it.",
    cache: (queryClient, link) => dropRow(queryClient, linksKey, link.id),
    refetch: entityWrites,
  });
}
