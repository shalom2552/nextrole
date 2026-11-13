import { defineEntityType } from "../entity-types.js";

export const organizationType = defineEntityType({
  slug: "organizations",
  labels: { singular: "Organization", plural: "Organizations" },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "kind", label: "Kind", kind: "singleOption", list: "organization-kinds" },
    { key: "website", label: "Website", kind: "url" },
    { key: "linkedin", label: "LinkedIn page", kind: "url" },
    { key: "location", label: "Location", kind: "singleOption", list: "locations" },
    { key: "notes", label: "Notes", kind: "richText", placeholder: "What do you know about them? Team, stack, culture…" },
  ],
  searchable: ["name", "location", "notes"],
  recordPage: { facts: ["kind", "location"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
});
