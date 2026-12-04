import { common, type OptionUserCounts as Users, optionHolders, optionUsersParts } from "./common.js";
import { article, capitalized, count, formatOverdue, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const usedOnce = (users: Users) => optionHolders(users) === 1;

const inUse = (users: Users) => `${common.optionUsersUse(users)} it.`;

const historyOnly = (history: number) => `The ${terms.stageHistory.sentence} of ${count(history, terms.record.sentence)} names it.`;

const historyMoves = `${capitalized(terms.stageHistory.sentence)} that names it moves there too.`;

const those = (users: Users) => {
  if (usedOnce(users)) return users.profile ? "it" : `that ${users.links ? terms.link.sentence.one : terms.record.sentence.one}`;
  if (users.profile || (users.records && users.links)) return "they";
  return `those ${users.links ? terms.link.sentence.many : terms.record.sentence.many}`;
};

const usedBy = (users: Users, then: (subject: string, one: boolean) => string) =>
  optionHolders(users) === 0 && users.history
    ? `${historyOnly(users.history)} ${then("it", true)}`
    : `${inUse(users)} ${then(those(users), usedOnce(users))}${users.history ? ` ${historyMoves}` : ""}`;

function clearFrom(users: Users) {
  const [only, ...more] = optionUsersParts(users, "title");
  return `Clear from ${more.length === 0 && only ? only : "All"}`;
}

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
    description: (categories: string) =>
      `The steps of ${article(terms.application.sentence.one)} ${terms.application.sentence.one}, in order. Each ${terms.stage.sentence.one} counts as ${categories}.`,
    rule: `Keep at least one open ${terms.stage.sentence.one}.`,
    categoryLabel: "Category",
    categoryDescription: `What the ${terms.pipeline.sentence} counts this ${terms.stage.sentence.one} as.`,
  },

  colors: {
    title: terms.color.title.many,
    description: `The ${terms.color.sentence.many} ${terms.stage.sentence.many}, ${terms.note.sentence.many} and ${terms.list.sentence.one} ${terms.option.sentence.many} can use.`,
    loadError: common.loadError(terms.color.title.many),
    pickerLabel: terms.palette.title,
    choose: `Choose a ${terms.color.title.one}`,
    none: `No ${terms.color.title.one}`,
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
    emptyDescription: `${terms.list.title.many} you add show here.`,
    newList: `New ${terms.list.title.one}`,
    colorOn: `${terms.color.title.one} On`,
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
    description: `Renaming ${article(terms.option.sentence.one)} ${terms.option.sentence.one} changes it on every ${terms.record.sentence.one}.`,
    deleteButton: `Delete ${terms.list.title.one}`,
    deleteError: `Couldn’t delete the ${terms.list.sentence.one}.`,
    usedByTitle: "Used By",
    fieldsLoadError: common.loadError(terms.field.title.many),
    unused: `No ${terms.field.sentence.many}`,
    colorDescription: `Shows each ${terms.option.sentence.one}’s ${terms.color.sentence.one} by its name.`,
  },

  options: {
    title: terms.option.title.many,
    addLabel: (option: Noun) => `Add ${option.title.one}`,
    loadError: (option: Noun) => common.loadError(option.title.many),
    emptyTitle: (option: Noun) => `No ${option.title.many}`,
    emptyDescription: (option: Noun) => `${option.title.many} you add show here.`,
  },

  deleteOption: {
    confirmTitle: (name: string) => `Delete ${quote(name)}?`,
    moveBody: (users: Users) => usedBy(users, (subject, one) => `Choose where ${subject} ${one ? "goes" : "go"}.`),
    noReplacementBody: (users: Users, option: Noun) =>
      usedBy(users, (subject, one) => `Add and save another ${option.sentence.one} first, so ${subject} ${one ? "has" : "have"} somewhere to go.`),
    confirmButton: common.delete,
    replacementLabel: "Replacement",
    replacementPlaceholder: "Choose",
    clear: clearFrom,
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

  hints: {
    organizationKinds: `What ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one} is, like an employer, an agency, or a course.`,
    contactKinds: `Who ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} is, like a recruiter, a hiring manager, or a friend.`,
    locations: `Where ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one}, ${terms.contact.sentence.one}, or job is.`,
    roles: `What ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} does at ${article(terms.organization.sentence.one)} ${terms.organization.sentence.one}, the job ${article(terms.application.sentence.one)} ${terms.application.sentence.one} is for, or a job your ${terms.profile.sentence} looks for.`,
    hiringRoles: `What ${article(terms.contact.sentence.one)} ${terms.contact.sentence.one} does in ${article(terms.application.sentence.one)} ${terms.application.sentence.one}.`,
    mediums: `Where ${article(terms.interaction.sentence.one)} ${terms.interaction.sentence.one} happened, like email, a phone call, or in person.`,
  },

  fixed: {
    stageCategories: {
      title: terms.stageCategory.title.many,
      why: `Every ${terms.stage.sentence.one} has one. The ${terms.pipeline.sentence} reads the category, not the ${terms.stage.sentence.one}’s name.`,
      open: "Open",
      active: "Active",
      won: "Won",
      lost: "Lost",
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
    waitingStates: {
      title: "Waiting States",
      why: `Who acts next on ${article(terms.application.sentence.one)} ${terms.application.sentence.one} or ${terms.contact.sentence.one}, from its ${list([terms.interaction.sentence.many, terms.followUp.sentence.one, `latest ${terms.stage.sentence.one} change`], "and")}.`,
      followUpDue: `${terms.followUp.title.one} Due`,
      followUpOverdue: (days: number, length?: "long" | "short") => `${terms.followUp.title.one} ${formatOverdue(days, length)}`,
      waitingOnMe: terms.waitingOnMe.title,
      quiet: terms.quiet.title,
      waitingOnThem: terms.waitingOnThem.title,
      notStarted: "Not Started",
      closed: "Closed",
    },
    repeats: {
      title: "Repeats",
      why: `How often ${article(terms.reminder.sentence.one)} ${terms.reminder.sentence.one} comes back. Marking a repeating one done moves it to its next date.`,
      never: "Never",
      daily: "Daily",
      weekly: "Weekly",
      monthly: "Monthly",
    },
    reminderStates: {
      title: `${terms.reminder.title.one} States`,
      why: `Whether ${article(terms.reminder.sentence.one)} ${terms.reminder.sentence.one} is done. A done one no longer notifies you.`,
      open: "Open",
      done: "Done",
    },
    salaryPeriods: {
      title: "Salary Periods",
      why: "A salary is an amount per one of these. Sorting and filtering compare yearly amounts.",
      year: "Per Year",
      month: "Per Month",
      sentence: { year: "per year", month: "per month" },
    },
  },

  errors: {
    nameRequired: (option: Noun) => `Every ${option.sentence.one} needs a name.`,
    namesLabel: (option: Noun) => `${option.title.one} Names`,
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
    colorOnOrOff: `${terms.color.title.one} must be on or off.`,
  },
} as const;
