import { defineEntityType, type FieldOfKind } from "../entity-types.js";

// Exported on its own, so code that needs its list reads it with its kind and no cast.
export const applicationStageField = {
  key: "stage",
  label: "Stage",
  kind: "singleOption",
  list: "stages",
  required: true,
} as const satisfies FieldOfKind<"singleOption">;

export const applicationRoleField = { key: "role", label: "Role", kind: "singleOption", list: "roles" } as const satisfies FieldOfKind<"singleOption">;

// Named by its Organization, which always exists, since the role may be left blank.
export const applicationType = defineEntityType({
  slug: "applications",
  labels: { singular: "Application", plural: "Applications" },
  titleField: "organization",
  fields: [
    { key: "organization", label: "Organization", kind: "relation", target: "organizations", several: false },
    applicationRoleField,
    applicationStageField,
    { key: "notes", label: "Notes", kind: "richText", placeholder: "Add a note" },
  ],
  searchable: ["organization", "role", "notes"],
  recordPage: { facts: ["stage", "role"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
  duplicate: { reset: ["stage"] },
  subtitleField: "role",
  // Recent activity first, as the design opens.
  list: { sort: { field: "updatedAt", direction: "desc" } },
});
