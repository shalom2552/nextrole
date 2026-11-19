import { copy } from "../copy/index.js";
import type { OptionListRef } from "../option-lists/registry.js";
import type { EntityParts } from "../registry.js";
import type { CustomFieldDraft, NewList } from "./custom-fields.js";

const { fields: names, lists: starterLists } = copy.starter;

// A list made with its starter field, or the user's list of that title when one exists.
export type StarterList = NewList & { options: readonly string[] };

// `key` names the field to the install, which records it once made, so a field the user deletes stays deleted. Never
// reuse or change a key: a new key installs again, on every database.
export type StarterField = { key: string } & CustomFieldDraft<OptionListRef | StarterList>;

// Organization Interest and Application Priority share it: Applications install last and find it by title.
const priorities: StarterList = { new: starterLists.priorities.title, options: starterLists.priorities.options };

// The custom fields a fresh install brings to each record type, in this order. They are ordinary custom fields.
export const starterFields: EntityParts<readonly StarterField[]> = {
  organizations: [
    {
      key: "industry",
      label: names.industry,
      kind: "list",
      list: { new: starterLists.industries.title, options: starterLists.industries.options },
      several: false,
      showInTable: true,
    },
    {
      key: "size",
      label: names.size,
      kind: "list",
      list: { new: starterLists.companySizes.title, options: starterLists.companySizes.options },
      several: false,
      showInTable: false,
    },
    { key: "website", label: names.website, kind: "url", showInTable: true },
    { key: "linkedin", label: names.linkedin, kind: "url", showInTable: false },
    { key: "careers", label: names.careers, kind: "url", showInTable: false },
    { key: "interest", label: names.interest, kind: "list", list: priorities, several: false, showInTable: false },
    { key: "glassdoor", label: names.glassdoor, kind: "url", showInTable: false },
    {
      key: "techStack",
      label: names.techStack,
      kind: "list",
      list: { new: starterLists.techStack.title, options: starterLists.techStack.options },
      several: true,
      showInTable: false,
    },
  ],
  contacts: [
    { key: "role", label: names.role, kind: "list", list: "roles", several: false, showInTable: true },
    { key: "linkedin", label: names.linkedin, kind: "url", showInTable: true },
    { key: "location", label: names.location, kind: "list", list: "locations", several: false, showInTable: false },
    { key: "website", label: names.website, kind: "url", showInTable: false },
    {
      key: "howWeMet",
      label: names.howWeMet,
      kind: "list",
      list: { new: starterLists.howWeMet.title, options: starterLists.howWeMet.options },
      several: false,
      showInTable: false,
    },
    { key: "introducedBy", label: names.introducedBy, kind: "relation", target: "contacts", several: false, showInTable: false },
  ],
  // The first six were made by the migration that moved them off the Applications table, which also records them as
  // installed, so they hold their places; a field added here goes after them.
  applications: [
    { key: "location", label: names.location, kind: "list", list: "locations", several: false, showInTable: true },
    { key: "workMode", label: names.workMode, kind: "list", list: { new: starterLists.workModes.title, options: starterLists.workModes.options }, several: false, showInTable: true },
    { key: "salary", label: names.salary, kind: "salary", showInTable: true },
    {
      key: "source",
      label: names.source,
      kind: "list",
      list: { new: starterLists.sourceChannels.title, options: starterLists.sourceChannels.options },
      several: false,
      showInTable: true,
    },
    { key: "referrer", label: names.referrer, kind: "relation", target: "contacts", several: false, showInTable: true },
    { key: "posting", label: names.posting, kind: "url", showInTable: false },
    { key: "priority", label: names.priority, kind: "list", list: priorities, several: false, showInTable: true },
    { key: "deadline", label: names.deadline, kind: "date", time: false, showInTable: false },
    {
      key: "employmentType",
      label: names.employmentType,
      kind: "list",
      list: { new: starterLists.employmentTypes.title, options: starterLists.employmentTypes.options },
      several: false,
      showInTable: false,
    },
    {
      key: "level",
      label: names.level,
      kind: "list",
      list: { new: starterLists.levels.title, options: starterLists.levels.options },
      several: false,
      showInTable: false,
    },
  ],
};
