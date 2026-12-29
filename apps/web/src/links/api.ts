import {
  copy,
  type LinkDefinition,
  type LinkedFrom,
  type LinkOf,
  type LinkPatch,
  type LinkRowOf,
  type LinkSide,
  type LinkWithSidesOf,
  linkIdKey,
  linkNewKey,
  linkOrder,
  linkRowOnSide,
  linkSideNames,
  type Written,
} from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { dropRow, patchRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { sectionRead } from "../api/query-client";
import { entitiesKey } from "../api/keys";
import { entityWrites } from "../entities/api";
import { useUndoableMutation } from "../undo/undo";

const urlOf = (link: LinkDefinition) => `/api/links/${link.slug}`;

const linksKey = (link: LinkDefinition) => [...entitiesKey, "links", link.slug];

const sideKey = (link: LinkDefinition, side: string, id: string) => [...linksKey(link), side, id];

export type NewLink<Side extends string> = { [S in Side]: LinkSide } & LinkPatch;

type LinkToAdd<Side extends string> = { body: NewLink<Side>; name: string };

export function linkedSide<Side extends string>(of: LinkedFrom<Side>): [Side, string] {
  const [entry] = Object.entries(of) as [Side, string][];
  if (!entry) throw new Error("a link list names no record");
  return entry;
}

export function linksQuery<Side extends string>(link: LinkDefinition<string, Side>, of: LinkedFrom<Side>) {
  const [side, id] = linkedSide(of);
  return {
    queryKey: sideKey(link, side, id),
    queryFn: () => apiRequest<LinkRowOf<Side>[]>(`${urlOf(link)}?${new URLSearchParams({ [side]: id })}`),
    ...sectionRead,
  };
}

export function useLinks<Side extends string>(link: LinkDefinition<string, Side>, of: LinkedFrom<Side>) {
  return useQuery(linksQuery(link, of));
}

function sideEntry(side: string, given: LinkSide): [string, unknown] {
  return "id" in given ? [linkIdKey(side), given.id] : [linkNewKey(side), { name: given.name }];
}

export function useCreateLink<Side extends string>(link: LinkDefinition<string, Side>) {
  return useUndoableMutation({
    mutationFn: ({ body: { roleId, ...sides } }: LinkToAdd<Side>) =>
      apiRequest<Written<LinkWithSidesOf<Side>>>(urlOf(link), {
        method: "POST",
        body: {
          ...Object.fromEntries(linkSideNames(link).map((side) => sideEntry(side, (sides as Record<string, LinkSide>)[side] as LinkSide))),
          ...(roleId !== undefined && { roleId }),
        },
      }),
    said: { kind: "added", thing: copy.terms.link },
    errorToast: ({ name }) => copy.records.links.linkError(name),
    cache: (queryClient, written) => {
      for (const side of linkSideNames(link)) {
        putRow(queryClient, sideKey(link, side, (written as LinkWithSidesOf)[linkIdKey(side)] as string), linkRowOnSide(link, side, written), linkOrder);
      }
    },
    refetch: entityWrites,
  });
}

export function useUpdateLink(link: LinkDefinition) {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LinkPatch }) => apiRequest<Written<LinkOf>>(`${urlOf(link)}/${id}`, { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: (queryClient, written) => patchRow(queryClient, linksKey(link), written),
    refetch: entityWrites,
  });
}

export function useRemoveLink(link: LinkDefinition, name: string) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<LinkOf>>(`${urlOf(link)}/${id}`, { method: "DELETE" }),
    said: { kind: "removed", thing: copy.terms.link },
    errorToast: copy.records.links.removeError(name),
    cache: (queryClient, written) => dropRow(queryClient, linksKey(link), written.id),
    refetch: entityWrites,
  });
}
