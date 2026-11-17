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
    { key: "location", label: "Location", kind: "singleOption", list: "locations" },
    { key: "workMode", label: "Work mode", kind: "singleOption", list: "work-modes" },
    { key: "source", label: "Source", kind: "singleOption", list: "source-channels" },
    { key: "referrer", label: "Referred by", kind: "relation", target: "contacts", several: false },
    { key: "referringOrganization", label: "Referring organization", kind: "relation", target: "organizations", several: false },
    { key: "salary", label: "Salary", kind: "salary" },
    { key: "posting", label: "Posting", kind: "url" },
    { key: "notes", label: "Notes", kind: "richText", placeholder: "Add a note" },
  ],
  searchable: ["organization", "role", "notes"],
  recordPage: { facts: ["role", "location"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
  duplicate: { reset: ["stage"] },
  nameLead: "role",
  // Recent activity first, as the design opens; the two least read columns stay off so Organization and Role read in
  // full on a wide screen.
  list: { sort: { field: "updatedAt", direction: "desc" }, hiddenColumns: ["referringOrganization", "posting"] },
});
