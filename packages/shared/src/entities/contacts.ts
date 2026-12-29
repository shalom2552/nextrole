import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";
import { followUpField } from "../fields/follow-up.js";
import { lastContactField } from "./interactions.js";

export const contactType = defineEntityType({
  slug: "contacts",
  labels: terms.contact,
  titleField: "name",
  fields: [
    { key: "name", label: records.fields.name, kind: "text" },
    { key: "kind", label: terms.kind.title.one, kind: "singleOption", list: "contact-kinds" },
    { key: "email", label: records.fields.email, kind: "email" },
    { key: "phone", label: records.fields.phone, kind: "phone" },
    lastContactField,
    followUpField,
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["name", "email", "phone", "notes"],
  recordPage: { facts: ["kind"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  list: { sort: { field: "relevance", direction: "asc" } },
});
