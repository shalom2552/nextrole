import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType, type FieldOfKind } from "../entity-types.js";
import { followUpField } from "../fields/follow-up.js";
import { lastContactField, waitingField } from "./interactions.js";

export const applicationStageField = {
  key: "stage",
  label: terms.stage.title.one,
  kind: "singleOption",
  list: "stages",
  required: true,
} as const satisfies FieldOfKind<"singleOption">;

export const applicationAppliedField = {
  key: "applied",
  label: terms.applied.title,
  kind: "date",
  time: true,
  dayOnly: true,
  computed: true,
  noValue: records.applied.none,
} as const satisfies FieldOfKind<"date">;

export const applicationRoleField = { key: "role", label: terms.role.title.one, kind: "singleOption", list: "roles" } as const satisfies FieldOfKind<"singleOption">;

export const applicationType = defineEntityType({
  slug: "applications",
  labels: terms.application,
  titleField: "organization",
  fields: [
    { key: "organization", label: terms.organization.title.one, kind: "relation", target: "organizations", several: false },
    applicationRoleField,
    applicationStageField,
    applicationAppliedField,
    waitingField,
    lastContactField,
    followUpField,
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["organization", "role", "notes"],
  recordPage: { facts: ["stage", "waiting", "role"], notes: "notes" },
  capabilities: { taggable: true, linkable: true, inNav: true },
  duplicate: { reset: ["stage", "followUp"] },
  subtitleField: "role",
  list: { sort: { field: "relevance", direction: "asc" }, kanban: "stage", cardFields: ["applied", "source", "referrer"] },
});
