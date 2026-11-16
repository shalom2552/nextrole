import { defineEntityType } from "../entity-types.js";

export const contactType = defineEntityType({
  slug: "contacts",
  labels: { singular: "Contact", plural: "Contacts" },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "kind", label: "Kind", kind: "singleOption", list: "contact-kinds" },
    { key: "email", label: "Email", kind: "email" },
    { key: "phone", label: "Phone", kind: "phone" },
    { key: "notes", label: "About", kind: "richText", placeholder: "Add a note" },
  ],
  searchable: ["name", "email", "phone", "notes"],
  recordPage: { facts: ["kind"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
});
