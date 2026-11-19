import { common } from "./common.js";
import { article, plural, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

// What holds an option, as the delete dialog counts it: records that have it in a field, links that have it as their role.
interface Users {
  records: number;
  links: number;
}

const usedOnce = ({ records, links }: Users) => records + links === 1;

const inUse = (users: Users) => `${common.optionUsers(users)} ${plural(users.records + users.links, { one: "uses", many: "use" })} it.`;

const those = (users: Users) => {
  if (usedOnce(users)) return `that ${users.links ? terms.link.sentence.one : terms.record.sentence.one}`;
  if (users.records && users.links) return "them";
  return `those ${users.links ? terms.link.sentence.many : terms.record.sentence.many}`;
};

export const optionLists = {
  name: "Name",

  page: {
    title: terms.fieldsAndLists.title,
    navLabel: `${terms.fieldsAndLists.title} sections`,
    recordTypesLabel: terms.recordType.title.many,
  },

  sections: {
    fields: terms.field.title.many,
    stages: terms.stage.title.many,
    lists: terms.list.title.many,
    colors: terms.color.title.many,
    builtIn: terms.builtIn.title,
  },

  stages: {
    title: terms.stage.title.many,
    // `categories` is the stage categories in sentence form, joined with "or".
    description: (categories: string) =>
      `An ${terms.application.title.one}'s steps, in order. The category is what the ${terms.pipeline.sentence} counts a ${terms.stage.title.one} as: ${categories}.`,
    addLabel: `Add ${terms.stage.title.one}`,
    rule: `Keep at least one open ${terms.stage.sentence.one}.`,
    categoryLabel: "Category",
    categoryDescription: `What the ${terms.pipeline.sentence} counts this ${terms.stage.sentence.one} as.`,
  },

  colors: {
    title: terms.color.title.many,
    description: `${terms.color.title.many} a ${terms.stage.title.one} can take.`,
    addLabel: `Add ${terms.color.sentence.one}`,
    loadError: common.loadError(terms.color.sentence.many),
    pickerLabel: terms.palette.title,
    colorOf: (name: string) => `Color of ${name}`,
    change: `Change ${terms.color.sentence.one}`,
  },

  builtIn: {
    title: terms.builtIn.title,
    description: "The app's logic reads these, so they can't be edited.",
  },

  index: {
    title: terms.list.title.many,
    description: `Choices for ${terms.select.title} ${terms.field.sentence.many}. Renaming one updates every ${terms.record.sentence.one}.`,
    loadError: common.loadError(terms.list.sentence.many),
    noMatchesTitle: common.noMatches,
    noMatchesDescription: (query: string) => `No ${terms.list.sentence.one} or ${terms.option.sentence.one} matches ${quote(query)}.`,
    emptyTitle: `No ${terms.list.sentence.many} yet`,
    emptyDescription: `${terms.list.title.many} hold the choices for ${terms.select.title} ${terms.field.sentence.many}.`,
    newList: `New ${terms.list.sentence.one}`,
  },

  newList: {
    title: `New ${terms.list.sentence.one}`,
    error: `Couldn't create ${terms.list.sentence.one}.`,
    creating: "Creating…",
    createButton: `Create ${terms.list.sentence.one}`,
  },

  sheet: {
    fallbackTitle: terms.list.title.one,
    builtInLabel: `${terms.builtIn.title} ${terms.list.sentence.one}`,
    nameLabel: `${terms.list.title.one} name`,
    deleteButton: `Delete ${terms.list.sentence.one}`,
    usedByTitle: "Used by",
    fieldsLoadError: common.loadError(terms.field.sentence.many),
    unused: `Not used by any ${terms.field.sentence.one}.`,
  },

  options: {
    title: terms.option.title.many,
    addLabel: `Add ${terms.option.sentence.one}`,
    loadError: (option: Noun) => common.loadError(option.sentence.many),
    emptyTitle: (option: Noun) => `No ${option.sentence.many} yet`,
    emptyDescription: (option: Noun) => `${option.title.many} you add show up here.`,
  },

  deleteOption: {
    confirmTitle: (name: string) => `Delete ${quote(name)}?`,
    moveBody: (users: Users) => `${inUse(users)} Move ${those(users)} to:`,
    // `option` names what the list holds: "Add and save another stage first".
    noReplacementBody: (users: Users, option: Noun) =>
      `${inUse(users)} Add and save another ${option.sentence.one} first, so ${those(users)} ${usedOnce(users) ? "has" : "have"} somewhere to go.`,
    confirmButton: common.delete,
    replacementLabel: "Replacement",
    replacementPlaceholder: "Choose one",
    clear: (users: Users) => `Clear from ${common.optionUsers(users)}`,
  },

  picker: {
    // `label` is the field's label in the case the sentence wants.
    placeholder: (label: string) => `Set ${label}`,
    notLoaded: "Couldn't load",
    addError: "Couldn't add.",
    searchLabel: (label: string) => `Search ${label}`,
    search: common.search,
    searchOrCreate: "Search or create",
    loadError: (option: Noun) => `Couldn't load ${option.sentence.many}.`,
    loading: common.loading,
    create: (typed: string) => `Create ${quote(typed)}`,
    editList: `Edit ${terms.list.sentence.one}`,
  },

  // The hints under the built-in lists' titles.
  hints: {
    organizationKinds: "Employers, agencies, communities, courses.",
    contactKinds: "Recruiters, hiring managers, friends.",
    locations: "Cities, countries, or remote.",
    roles: `What a ${terms.contact.title.one} does at an ${terms.organization.title.one}, or the job an ${terms.application.title.one} is for.`,
    hiringRoles: `What a ${terms.contact.title.one} does in an ${terms.application.title.one}.`,
  },

  fixed: {
    stageCategories: {
      title: terms.stageCategory.title.many,
      why: `Every ${terms.stage.title.one} has one. The ${terms.pipeline.sentence} reads the category, not the ${terms.stage.title.one}'s name.`,
      open: "Open",
      active: "Active",
      won: "Won",
      lost: "Lost",
    },
    interactionKinds: {
      title: `${terms.interaction.title.one} kinds`,
      why: `What an ${terms.interaction.sentence.one} was; follow-ups and stats count them by kind.`,
      message: "Message",
      call: "Call",
      meeting: "Meeting",
    },
    interactionDirections: {
      title: `${terms.interaction.title.one} directions`,
      why: `Who started an ${terms.interaction.sentence.one}; a reply is an incoming message.`,
      outgoing: "Outgoing",
      incoming: "Incoming",
    },
    salaryPeriods: {
      title: "Salary periods",
      why: "A salary is an amount per one of these; sorting and filtering compare its yearly value.",
      year: "Per year",
      month: "Per month",
    },
  },

  // Refusals of an option list save or a list create, from the shared parsers.
  errors: {
    nameRequired: (option: Noun) => `Every ${option.sentence.one} needs a name.`,
    namesLabel: (option: Noun) => `${option.title.one} names`,
    // An option as an error names it: Stage “Applied”.
    optionLabel: (option: Noun, name: string) => `${option.title.one} ${quote(name)}`,
    hexColor: (label: string) => `${label} must be a hex color like #3b82f6.`,
    paletteColor: (label: string) => `${label} needs a color from the ${terms.palette.sentence}.`,
    unknownExtra: (label: string, key: string) => `${label}: unknown field ${key}.`,
    extra: (label: string, error: string) => `${label}: ${error}`,
    notAList: "The list must be a list of options.",
    invalidId: "The list has an option with an invalid id.",
    sameOptionTwice: "The list has the same option twice.",
    duplicateName: (option: Noun, name: string) => `There are two ${option.sentence.many} named ${quote(name)}.`,
    keptAndDeleted: "An option can't both stay and be deleted.",
    replacedNotDeleted: "Only a deleted option can be replaced.",
    replacementNotKept: "A replacement must be an option that stays.",
    clearedNotDeleted: "Only a deleted option can be cleared.",
    replacedAndCleared: "An option is either replaced or cleared.",
    nameTaken: (option: Noun, name: string) => `${article(option.sentence.one, { start: true })} ${option.sentence.one} named ${quote(name)} exists.`,
    listNotObject: "A list must be an object.",
    unknownSetting: (key: string) => `Unknown setting: ${key}.`,
  },
} as const;
