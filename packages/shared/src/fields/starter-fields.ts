import { copy } from "../copy/index.js";
import type { OptionListRef } from "../option-lists/registry.js";
import type { EntityParts } from "../registry.js";
import type { CustomFieldDraft, NewList } from "./custom-fields.js";

const { fields: names, lists: starterLists } = copy.starter;

export type StarterList = NewList & { options: readonly string[] };

export type StarterField = { key: string } & CustomFieldDraft<OptionListRef | StarterList>;

const priorities: StarterList = { new: starterLists.priorities.title, options: starterLists.priorities.options };

export const starterFields: EntityParts<readonly StarterField[]> = {
  organizations: [
    {
      key: "industry",
      label: names.industry,
      kind: "list",
      list: { new: starterLists.industries.title, options: starterLists.industries.options },
      several: false,
      showInTable: true,
      showOnCards: false,
    },
    {
      key: "size",
      label: names.size,
      kind: "list",
      list: { new: starterLists.companySizes.title, options: starterLists.companySizes.options },
      several: false,
      showInTable: false,
      showOnCards: false,
    },
    { key: "website", label: names.website, kind: "url", showInTable: true, showOnCards: false },
    { key: "linkedin", label: names.linkedin, kind: "url", showInTable: false, showOnCards: false },
    { key: "careers", label: names.careers, kind: "url", showInTable: false, showOnCards: false },
    { key: "interest", label: names.interest, kind: "list", list: priorities, several: false, showInTable: false, showOnCards: false },
    { key: "glassdoor", label: names.glassdoor, kind: "url", showInTable: false, showOnCards: false },
    {
      key: "techStack",
      label: names.techStack,
      kind: "list",
      list: { new: starterLists.techStack.title, options: starterLists.techStack.options },
      several: true,
      showInTable: false,
      showOnCards: false,
    },
  ],
  contacts: [
    { key: "role", label: names.role, kind: "list", list: "roles", several: false, showInTable: true, showOnCards: true },
    { key: "linkedin", label: names.linkedin, kind: "url", showInTable: true, showOnCards: false },
    { key: "location", label: names.location, kind: "list", list: "locations", several: false, showInTable: false, showOnCards: false },
    { key: "website", label: names.website, kind: "url", showInTable: false, showOnCards: false },
    {
      key: "howWeMet",
      label: names.howWeMet,
      kind: "list",
      list: { new: starterLists.howWeMet.title, options: starterLists.howWeMet.options },
      several: false,
      showInTable: false,
      showOnCards: false,
    },
    { key: "introducedBy", label: names.introducedBy, kind: "relation", target: "contacts", several: false, showInTable: false, showOnCards: false },
  ],
  applications: [
    { key: "location", label: names.location, kind: "list", list: "locations", several: false, showInTable: true, showOnCards: false },
    { key: "workMode", label: names.workMode, kind: "list", list: { new: starterLists.workModes.title, options: starterLists.workModes.options }, several: false, showInTable: true, showOnCards: false },
    { key: "salary", label: names.salary, kind: "salary", showInTable: true, showOnCards: false },
    {
      key: "source",
      label: names.source,
      kind: "list",
      list: { new: starterLists.sourceChannels.title, options: starterLists.sourceChannels.options },
      several: false,
      showInTable: true,
      showOnCards: true,
    },
    { key: "referrer", label: names.referrer, kind: "relation", target: "contacts", several: false, showInTable: true, showOnCards: true },
    { key: "posting", label: names.posting, kind: "url", showInTable: false, showOnCards: false },
    { key: "priority", label: names.priority, kind: "list", list: priorities, several: false, showInTable: true, showOnCards: false },
    { key: "deadline", label: names.deadline, kind: "date", time: false, showInTable: false, showOnCards: false },
    {
      key: "employmentType",
      label: names.employmentType,
      kind: "list",
      list: { new: starterLists.employmentTypes.title, options: starterLists.employmentTypes.options },
      several: false,
      showInTable: false,
      showOnCards: false,
    },
    {
      key: "level",
      label: names.level,
      kind: "list",
      list: { new: starterLists.levels.title, options: starterLists.levels.options },
      several: false,
      showInTable: false,
      showOnCards: false,
    },
  ],
  interactions: [],
};
