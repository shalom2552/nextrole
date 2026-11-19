import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";

export const contactType = defineEntityType({
  slug: "contacts",
  labels: terms.contact,
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "kind", label: terms.kind.title.one, kind: "singleOption", list: "contact-kinds" },
    { key: "email", label: "Email", kind: "email" },
    { key: "phone", label: "Phone", kind: "phone" },
    { key: "notes", label: terms.about.title, kind: "richText", placeholder: "Add a note" },
  ],
  searchable: ["name", "email", "phone", "notes"],
  recordPage: { facts: ["kind"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
});
