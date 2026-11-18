import type { OptionListRef } from "../option-lists/registry.js";
import type { EntityParts } from "../registry.js";
import type { CustomFieldDraft, NewList } from "./custom-fields.js";

// A list made with its starter field, or the user's list of that title when one exists.
export type StarterList = NewList & { options: readonly string[] };

// `key` names the field to the install, which records it once made, so a field the user deletes stays deleted. Never
// reuse or change a key: a new key installs again, on every database.
export type StarterField = { key: string } & CustomFieldDraft<OptionListRef | StarterList>;

// The custom fields a fresh install brings to each record type, in this order. They are ordinary custom fields.
export const starterFields: EntityParts<readonly StarterField[]> = {
  organizations: [
    {
      key: "industry",
      label: "Industry",
      kind: "list",
      list: {
        new: "Industries",
        options: ["Software", "Finance", "Healthcare", "Education", "Retail", "Manufacturing", "Consulting", "Media", "Government", "Nonprofit", "Telecom", "Energy"],
      },
      several: false,
      showInTable: true,
    },
    {
      key: "size",
      label: "Size",
      kind: "list",
      list: { new: "Company sizes", options: ["1–10", "11–50", "51–200", "201–500", "501–1,000", "1,001–5,000", "5,001+"] },
      several: false,
      showInTable: false,
    },
    { key: "website", label: "Website", kind: "url", showInTable: true },
    { key: "linkedin", label: "LinkedIn", kind: "url", showInTable: false },
    { key: "careers", label: "Careers page", kind: "url", showInTable: false },
    { key: "hiring", label: "Hiring now", kind: "checkbox", showInTable: true },
  ],
  contacts: [
    { key: "jobTitle", label: "Job title", kind: "text", showInTable: true },
    { key: "location", label: "Location", kind: "list", list: "locations", several: false, showInTable: true },
    { key: "linkedin", label: "LinkedIn", kind: "url", showInTable: false },
    { key: "website", label: "Website", kind: "url", showInTable: false },
    { key: "lastTalked", label: "Last talked", kind: "date", time: true, showInTable: true },
    { key: "warmIntro", label: "Warm intro", kind: "checkbox", showInTable: false },
  ],
  // Made by the migration that moved these off the Applications table, which also records them as installed.
  applications: [
    { key: "location", label: "Location", kind: "list", list: "locations", several: false, showInTable: true },
    { key: "workMode", label: "Work mode", kind: "list", list: { new: "Work modes", options: ["Onsite", "Hybrid", "Remote"] }, several: false, showInTable: true },
    { key: "salary", label: "Salary", kind: "salary", showInTable: true },
    {
      key: "source",
      label: "Source",
      kind: "list",
      list: { new: "Source channels", options: ["Referral", "LinkedIn", "Academy", "Agency", "Direct", "Meetup"] },
      several: false,
      showInTable: true,
    },
    { key: "referrer", label: "Referred by", kind: "relation", target: "contacts", several: false, showInTable: true },
    { key: "referringOrganization", label: "Referring organization", kind: "relation", target: "organizations", several: false, showInTable: false },
    { key: "posting", label: "Posting", kind: "url", showInTable: false },
  ],
};
