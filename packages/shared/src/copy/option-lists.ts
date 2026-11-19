import { common } from "./common.js";
import { article, capitalized, count, list, plural, quote } from "./format.js";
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

// `common.optionUsers` in title form, for a button: "Clear from 3 Records".
const usersTitle = ({ records, links }: Users) =>
  list([...(records > 0 || links === 0 ? [count(records, terms.record.title)] : []), ...(links > 0 ? [count(links, terms.link.title)] : [])], "and");

export const optionLists = {
  name: common.name,

  page: {
    title: terms.fieldsAndLists.title,
    navLabel: `${terms.fieldsAndLists.title} Sections`,
    recordTypesLabel: terms.recordType.title.many,
  },

  sections: {
    fields: terms.field.title.many,
    stages: terms.stage.title.many,
    lists: terms.list.title.many,
    colors: terms.color.title.many,
    builtIn: terms.builtIn.title,
  },

  fields: {
    title: terms.field.title.many,
    description: `What each ${terms.recordType.sentence.one} holds. ${article(terms.field.sentence.one, { start: true })} ${terms.field.sentence.one} you add shows on every ${terms.record.sentence.one} of its type.`,
  },

  stages: {
    title: terms.stage.title.many,
    // `categories` is the stage categories in sentence form, joined with "or".
    description: (categories: string) =>
      `The steps of ${article(terms.application.sentence.one)} ${terms.application.sentence.one}, in order. Each ${terms.stage.sentence.one} counts as ${categories}.`,
    addLabel: `Add ${terms.stage.title.one}`,
    rule: `Keep at least one open ${terms.stage.sentence.one}.`,
    categoryLabel: "Category",
    categoryDescription: `What the ${terms.pipeline.sentence} counts this ${terms.stage.sentence.one} as.`,
  },

  colors: {
    title: terms.color.title.many,
    description: `The ${terms.color.sentence.many} ${article(terms.stage.sentence.one)} ${terms.stage.sentence.one} can use.`,
    addLabel: `Add ${terms.color.title.one}`,
    loadError: common.loadError(terms.color.title.many),
    pickerLabel: terms.palette.title,
    colorOf: (name: string) => `Color of ${name}`,
    change: `Change ${terms.color.title.one}`,
  },

  builtIn: {
    title: terms.builtIn.title,
    description: `Fixed ${terms.list.sentence.many} the app relies on. They can’t be changed.`,
  },

  index: {
    title: terms.list.title.many,
    description: `The ${terms.option.sentence.many} ${terms.select.sentence} ${terms.field.sentence.many} pick from.`,
    loadError: common.loadError(terms.list.title.many),
    noMatchesTitle: common.noMatchesTitle,
    noMatchesDescription: (query: string) => `No ${terms.list.sentence.many} or ${terms.option.sentence.many} match ${quote(query)}.`,
    emptyTitle: `No ${terms.list.title.many}`,
    emptyDescription: `${terms.list.title.many} you add show up here.`,
    newList: `New ${terms.list.title.one}`,
  },

  newList: {
    title: `New ${terms.list.title.one}`,
    description: `Name the ${terms.list.sentence.one}, then add its ${terms.option.sentence.many}.`,
    error: `Couldn’t add the ${terms.list.sentence.one}.`,
    creating: "Adding…",
    createButton: common.add,
  },

  sheet: {
    fallbackTitle: terms.list.title.one,
    builtInLabel: `${terms.builtIn.title} ${terms.list.title.one}`,
    nameLabel: `${terms.list.title.one} Name`,
    // The sheet of a list of the user's own; a built-in list's sheet shows its hint.
    description: `Renaming ${article(terms.option.sentence.one)} ${terms.option.sentence.one} changes it on every ${terms.record.sentence.one}.`,
    deleteButton: `Delete ${terms.list.title.one}`,
    // The api's reason follows: “Sizes” is used by Size (Organizations).
    deleteError: `Couldn’t delete the ${terms.list.sentence.one}.`,
    usedByTitle: "Used By",
    fieldsLoadError: common.loadError(terms.field.title.many),
    unused: `No ${terms.field.sentence.many}`,
  },

  options: {
    title: terms.option.title.many,
    addLabel: `Add ${terms.option.title.one}`,
    loadError: (option: Noun) => common.loadError(option.title.many),
    emptyTitle: (option: Noun) => `No ${option.title.many}`,
    emptyDescription: (option: Noun) => `${option.title.many} you add show up here.`,
  },

  deleteOption: {
    confirmTitle: (name: string) => `Delete ${quote(name)}?`,
    moveBody: (users: Users) => `${inUse(users)} Choose where ${those(users)} ${usedOnce(users) ? "goes" : "go"}.`,
    // `option` names what the list holds: "Add and save another stage first".
    noReplacementBody: (users: Users, option: Noun) =>
      `${inUse(users)} Add and save another ${option.sentence.one} first, so ${those(users)} ${usedOnce(users) ? "has" : "have"} somewhere to go.`,
    confirmButton: common.delete,
    replacementLabel: "Replacement",
    replacementPlaceholder: "Choose",
    clear: (users: Users) => `Clear from ${usersTitle(users)}`,
  },

  picker: {
    notLoaded: "Not loaded",
    addError: (typed: string) => `Couldn’t add ${quote(typed)}.`,
    searchLabel: (label: string) => `Search ${label}`,
    search: common.search,
    searchOrCreate: "Search or add",
    loadError: (option: Noun) => common.loadError(option.title.many),
    loading: common.loading,
    create: (typed: string) => `Add ${quote(typed)}`,
    editList: `Edit ${terms.list.title.one}`,
  },

  // The hints under the built-in lists' titles.
  hints: {
    organizationKinds: `What ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one} is, like an employer, an agency, or a course.`,
    contactKinds: `Who ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} is, like a recruiter, a hiring manager, or a friend.`,
    locations: `Where ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one}, ${terms.contact.sentence.one}, or job is.`,
    roles: `What ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} does at ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one}, or the job ${article(terms.application.sentence.one)} ${terms.application.sentence.one} is for.`,
    hiringRoles: `What ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} does in ${article(terms.application.sentence.one)} ${terms.application.sentence.one}.`,
  },

  fixed: {
    stageCategories: {
      title: terms.stageCategory.title.many,
      why: `Every ${terms.stage.sentence.one} has one. The ${terms.pipeline.sentence} reads the category, not the ${terms.stage.sentence.one}’s name.`,
      open: "Open",
      active: "Active",
      won: "Won",
      lost: "Lost",
      // The names in running text ("counts as open, active, won, or lost").
      sentence: { open: "open", active: "active", won: "won", lost: "lost" },
    },
    interactionKinds: {
      title: `${terms.interaction.title.one} Kinds`,
      why: `What ${article(terms.interaction.sentence.one)} ${terms.interaction.sentence.one} was. Follow-ups and stats count them by kind.`,
      message: "Message",
      call: "Call",
      meeting: "Meeting",
    },
    interactionDirections: {
      title: `${terms.interaction.title.one} Directions`,
      why: `Who started ${article(terms.interaction.sentence.one)} ${terms.interaction.sentence.one}. A reply is an incoming message.`,
      outgoing: "Outgoing",
      incoming: "Incoming",
    },
    salaryPeriods: {
      title: "Salary Periods",
      why: "A salary is an amount per one of these. Sorting and filtering compare yearly amounts.",
      year: "Per Year",
      month: "Per Month",
      // The periods in running text ("165,000 per year").
      sentence: { year: "per year", month: "per month" },
    },
  },

  // Refusals of an option list save or a list create, from the shared parsers.
  errors: {
    nameRequired: (option: Noun) => `Every ${option.sentence.one} needs a name.`,
    namesLabel: (option: Noun) => `${option.title.one} Names`,
    // An option as an error names it: Stage “Applied”.
    optionLabel: (option: Noun, name: string) => `${capitalized(option.sentence.one)} ${quote(name)}`,
    hexColor: (label: string) => `${label} must be a hex color, like #3b82f6.`,
    paletteColor: (label: string) => `${label} needs a color from ${terms.palette.sentence}.`,
    unknownExtra: (label: string, key: string) => `${label} has an unknown setting ${quote(key)}.`,
    extra: (label: string, error: string) => `${label}: ${error}`,
    notAList: `The ${terms.option.sentence.many} must be sent as a list.`,
    invalidId: `${article(terms.option.sentence.one, { start: true })} ${terms.option.sentence.one} in the ${terms.list.sentence.one} has an ID that isn’t valid.`,
    sameOptionTwice: `The ${terms.list.sentence.one} has the same ${terms.option.sentence.one} twice.`,
    keptAndDeleted: `${article(terms.option.sentence.one, { start: true })} ${terms.option.sentence.one} can’t both stay and be deleted.`,
    replacedNotDeleted: `Only a deleted ${terms.option.sentence.one} can be replaced.`,
    replacementNotKept: `A replacement must be ${article(terms.option.sentence.one)} ${terms.option.sentence.one} that stays.`,
    clearedNotDeleted: `Only a deleted ${terms.option.sentence.one} can be cleared.`,
    replacedAndCleared: `${article(terms.option.sentence.one, { start: true })} ${terms.option.sentence.one} is either replaced or cleared, not both.`,
    duplicateName: (option: Noun, name: string) => `There are two ${option.sentence.many} named ${quote(name)}.`,
    nameTaken: (option: Noun, name: string) => `${article(option.sentence.one, { start: true })} ${option.sentence.one} named ${quote(name)} already exists.`,
    listNotObject: `${article(terms.list.sentence.one, { start: true })} ${terms.list.sentence.one} must be a set of named values.`,
    unknownSetting: (key: string) => `Unknown ${terms.list.sentence.one} setting ${quote(key)}.`,
  },
} as const;
