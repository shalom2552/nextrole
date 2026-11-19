import type { OptionListRef } from "../option-lists/registry.js";
import type { EntityParts } from "../registry.js";
import type { CustomFieldDraft, NewList } from "./custom-fields.js";

// A list made with its starter field, or the user's list of that title when one exists.
export type StarterList = NewList & { options: readonly string[] };

// `key` names the field to the install, which records it once made, so a field the user deletes stays deleted. Never
// reuse or change a key: a new key installs again, on every database.
export type StarterField = { key: string } & CustomFieldDraft<OptionListRef | StarterList>;

// Organization Interest and Application Priority share it: Applications install last and find it by title.
const priorities: StarterList = { new: "Priorities", options: ["High", "Medium", "Low"] };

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
    { key: "interest", label: "Interest", kind: "list", list: priorities, several: false, showInTable: false },
    { key: "glassdoor", label: "Glassdoor", kind: "url", showInTable: false },
    {
      key: "techStack",
      label: "Tech stack",
      kind: "list",
      list: {
        new: "Tech stack",
        options: ["TypeScript", "JavaScript", "Python", "Go", "Java", "C#", "C++", "Rust", "Ruby", "Kotlin", "Swift", "React", "Node.js", "AWS", "Kubernetes"],
      },
      several: true,
      showInTable: false,
    },
  ],
  contacts: [
    { key: "role", label: "Role", kind: "list", list: "roles", several: false, showInTable: true },
    { key: "linkedin", label: "LinkedIn", kind: "url", showInTable: true },
    { key: "location", label: "Location", kind: "list", list: "locations", several: false, showInTable: false },
    { key: "website", label: "Website", kind: "url", showInTable: false },
    {
      key: "howWeMet",
      label: "How we met",
      kind: "list",
      list: { new: "How we met", options: ["Former colleague", "School", "Meetup", "Conference", "LinkedIn", "Friend of a friend", "Online community"] },
      several: false,
      showInTable: false,
    },
    { key: "introducedBy", label: "Introduced by", kind: "relation", target: "contacts", several: false, showInTable: false },
  ],
  // The first six were made by the migration that moved them off the Applications table, which also records them as
  // installed, so they hold their places; a field added here goes after them.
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
    { key: "posting", label: "Posting", kind: "url", showInTable: false },
    { key: "priority", label: "Priority", kind: "list", list: priorities, several: false, showInTable: true },
    { key: "deadline", label: "Deadline", kind: "date", time: false, showInTable: false },
    {
      key: "employmentType",
      label: "Employment type",
      kind: "list",
      list: { new: "Employment types", options: ["Full-time", "Part-time", "Contract", "Freelance", "Internship"] },
      several: false,
      showInTable: false,
    },
    {
      key: "level",
      label: "Level",
      kind: "list",
      list: { new: "Levels", options: ["Junior", "Mid", "Senior", "Lead", "Staff", "Principal"] },
      several: false,
      showInTable: false,
    },
  ],
};
