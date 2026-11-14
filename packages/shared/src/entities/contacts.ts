import { defineEntityType } from "../entity-types.js";

export const contactType = defineEntityType({
  slug: "contacts",
  labels: { singular: "Contact", plural: "Contacts" },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "types", label: "Types", kind: "multiOption", list: "contact-types" },
    { key: "email", label: "Email", kind: "email" },
    { key: "phone", label: "Phone", kind: "phone" },
    { key: "location", label: "Location", kind: "singleOption", list: "locations" },
    { key: "methods", label: "Contact methods", kind: "labeledValues", list: "contact-method-kinds" },
    { key: "notes", label: "Notes", kind: "richText", placeholder: "Add notes" },
  ],
  searchable: ["name", "email", "phone", "location", "notes"],
  recordPage: { facts: ["types", "location"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
});
