import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";

export const organizationType = defineEntityType({
  slug: "organizations",
  labels: terms.organization,
  titleField: "name",
  fields: [
    { key: "name", label: records.fields.name, kind: "text" },
    { key: "kind", label: terms.kind.title.one, kind: "singleOption", list: "organization-kinds" },
    { key: "location", label: terms.location.title.one, kind: "singleOption", list: "locations" },
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["name", "location", "notes"],
  recordPage: { facts: ["kind", "location"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
});
