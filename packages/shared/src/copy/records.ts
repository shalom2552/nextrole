import { common } from "./common.js";
import { article, count, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { application, stage, stageHistoryEntry, record, link, role, mention, field } = terms;

export const records = {
  fields: {
    name: "Name",
    email: "Email",
    phone: "Phone",
    notePlaceholder: "Add a note",
    // What a box to type in shows while empty, by field type.
    urlPlaceholder: "https://…",
    emailPlaceholder: "name@example.com",
    phonePlaceholder: "+1 555 000 0000",
    amountPlaceholder: "Amount",
    empty: "Empty",
    clear: (label: string) => `Clear ${label}`,
    clearTooltip: "Clear",
    salaryPeriod: (label: string) => `${label} period`,
    openLink: (label: string) => `Open ${label}`,
    emailLink: (address: string) => `Email ${address}`,
    callLink: (number: string) => `Call ${number}`,
    underAMinute: "Under a minute",
  },

  relation: {
    createError: (type: Noun) => `Couldn't create the ${type.sentence.one}.`,
    // `label` may be the user's own field name, so it is lowercased here, not as a term.
    setPlaceholder: (label: string) => `Set ${label.toLowerCase()}`,
    open: (name: string) => `Open ${name}`,
    remove: (name: string) => `Remove ${name}`,
  },

  page: {
    notFoundTitle: "Not found",
    notFound: (type: Noun) => `${type.title.one} not found`,
    notFoundBody: "It may have been deleted, or the link is wrong.",
    backTo: (label: string) => `Back to ${label}`,
    loadFieldsError: (type: Noun) => common.loadError(`${type.sentence.one} ${field.sentence.many}`),
    createError: "Couldn't create it.",
    new: (type: Noun) => `New ${type.sentence.one}`,
    detailsTitle: "Details",
    noRole: `No ${role.sentence.one}`,
  },

  delete: {
    confirmTitle: (oneLine: string) => `Delete ${quote(oneLine)}?`,
    action: (type: Noun) => `Delete ${type.sentence.one}`,
    error: "Couldn't delete it.",
    duplicate: (type: Noun) => `Duplicate ${type.sentence.one}`,
    duplicateError: "Couldn't duplicate it.",
    // `going` holds counted names ("2 applications"); one record reads "Its application".
    deletedToo: (one: boolean, going: readonly string[]) => `${one ? "Its" : "Their"} ${list(going, "and")} will be deleted too.`,
    removedFromOne: (n: number) => `It will also be removed from ${count(n, record.sentence)}.`,
    removedFromMany: `They will also be removed from the ${record.sentence.many} that link to them.`,
  },

  applications: {
    empty: `No ${application.sentence.many} yet.`,
  },

  stageHistory: {
    add: `Add ${stageHistoryEntry.title.one}`,
    addTooltip: "Add entry",
    addTitle: "Add entry",
    editTitle: "Edit entry",
    soFar: (length: string) => `${length} so far`,
    editEntry: (stageName: string, day: string, length: string) => `Edit ${stageName}, ${day}, ${length}`,
    stagePlaceholder: `Set ${stage.title.one}`,
    date: "Date",
    adding: "Adding…",
    addError: "Couldn't add it.",
    deleteError: "Couldn't delete it.",
    onlyEntry: `${article(application.title.one, { start: true })} ${application.title.one} always has a ${stage.title.one}, so its only entry can't be deleted.`,
    currentStage: `This is the current ${stage.title.one}.`,
    futureError: (label: string) => `${label} can't be in the future.`,
    notObjectError: "An entry must be an object.",
  },

  links: {
    add: (names: Noun) => `Add ${names.sentence.one}`,
    edit: (oneLine: string) => `Edit ${oneLine}`,
    linkError: "Couldn't link it.",
    removeError: "Couldn't remove it.",
    roleLabel: (side: Noun) => `${side.title.one} ${role.sentence.one}`,
    roleOptionError: (what: Noun) => `${what.title.one} must be one of its options.`,
    sideBothError: (label: string) => `${label} must be an existing or a new record, not both.`,
    sideExistingError: (label: string) => `${label} must be an existing record.`,
    notObjectError: `${article(link.sentence.one, { start: true })} ${link.sentence.one} must be an object.`,
  },

  mentions: {
    title: "Mentioned in",
    loadError: common.loadError(mention.sentence.many),
  },
} as const;
