import { copy } from "../copy/index.js";
import type { OptionListRef } from "../option-lists/registry.js";
import type { EntityParts } from "../registry.js";
import type { CustomFieldBase, CustomFieldSettings, CustomFieldSwitches, NewList } from "./custom-fields.js";

const { fields: names, lists: starterLists } = copy.starter;

export type StarterList = NewList & { options: readonly string[] };

type StarterField = { key: string; marksDone?: string } & Pick<CustomFieldBase, "label"> & Partial<CustomFieldSwitches> & CustomFieldSettings<OptionListRef | StarterList>;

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
    },
    {
      key: "size",
      label: names.size,
      kind: "list",
      list: { new: starterLists.companySizes.title, options: starterLists.companySizes.options },
      several: false,
    },
    { key: "website", label: names.website, kind: "url", showInTable: true },
    { key: "linkedin", label: names.linkedin, kind: "url" },
    { key: "careers", label: names.careers, kind: "url" },
    { key: "interest", label: names.interest, kind: "list", list: priorities, several: false },
    { key: "glassdoor", label: names.glassdoor, kind: "url" },
    {
      key: "techStack",
      label: names.techStack,
      kind: "list",
      list: { new: starterLists.techStack.title, options: starterLists.techStack.options },
      several: true,
    },
  ],
  contacts: [
    { key: "role", label: names.role, kind: "list", list: "roles", several: false, showInTable: true, showOnCards: true },
    { key: "linkedin", label: names.linkedin, kind: "url", showInTable: true },
    { key: "location", label: names.location, kind: "list", list: "locations", several: false },
    { key: "website", label: names.website, kind: "url" },
    {
      key: "howWeMet",
      label: names.howWeMet,
      kind: "list",
      list: { new: starterLists.howWeMet.title, options: starterLists.howWeMet.options },
      several: false,
    },
    { key: "introducedBy", label: names.introducedBy, kind: "relation", target: "contacts", several: false },
  ],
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
      showOnCards: true,
    },
    { key: "referrer", label: names.referrer, kind: "relation", target: "contacts", several: false, showInTable: true, showOnCards: true },
    { key: "posting", label: names.posting, kind: "url" },
    { key: "priority", label: names.priority, kind: "list", list: priorities, several: false, showInTable: true },
    { key: "deadline", label: names.deadline, kind: "date", time: false, showOnCalendar: true },
    {
      key: "employmentType",
      label: names.employmentType,
      kind: "list",
      list: { new: starterLists.employmentTypes.title, options: starterLists.employmentTypes.options },
      several: false,
    },
    {
      key: "level",
      label: names.level,
      kind: "list",
      list: { new: starterLists.levels.title, options: starterLists.levels.options },
      several: false,
    },
  ],
  interactions: [],
  notes: [],
  tasks: [
    { key: "priority", label: names.priority, kind: "list", list: priorities, several: false, showInTable: true },
    {
      key: "status",
      label: names.progress,
      kind: "list",
      list: { new: starterLists.taskStatuses.title, options: starterLists.taskStatuses.options },
      several: false,
      marksDone: starterLists.taskStatuses.done,
    },
  ],
  blocks: [],
};
