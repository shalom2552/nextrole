import { defineEntityType } from "../entity-types.js";

// Named by its Organization, which always exists, since the role may be left blank.
export const applicationType = defineEntityType({
  slug: "applications",
  labels: { singular: "Application", plural: "Applications" },
  titleField: "organization",
  fields: [
    { key: "organization", label: "Organization", kind: "relation", target: "organizations", several: false },
    { key: "role", label: "Role", kind: "text" },
    { key: "stage", label: "Stage", kind: "singleOption", list: "stages", required: true },
    { key: "notes", label: "Notes", kind: "richText", placeholder: "Add a note" },
  ],
  searchable: ["organization", "role", "notes"],
  recordPage: { facts: ["stage", "role"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
  duplicate: { reset: ["stage"] },
  nameLead: "role",
  // Recent activity first, as the design opens.
  list: { sort: { field: "updatedAt", direction: "desc" } },
});
