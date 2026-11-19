import { common } from "./common.js";
import { article, count, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { application, stage, record, link, role, mention, field, contact, organization } = terms;

export const records = {
  fields: {
    name: common.name,
    email: common.email,
    phone: common.phone,
    notePlaceholder: "Add a note",
    // What a box to type in shows while empty, by field type.
    urlPlaceholder: "https://…",
    emailPlaceholder: "name@example.com",
    phonePlaceholder: "+1 555 123 4567",
    amountPlaceholder: "Amount",
    clear: (label: string) => `Clear ${label}`,
    salaryPeriod: (label: string) => `${label} Period`,
    openLink: (label: string) => `Open ${label}`,
    emailLink: (address: string) => `Send Email to ${address}`,
    callLink: (number: string) => `Call ${number}`,
    // The tooltips of a link value's buttons; their screen reader names are the three above.
    openLinkTooltip: "Open Link",
    emailLinkTooltip: "Send Email",
    callLinkTooltip: "Call",
    underAMinute: "Under a minute",
  },

  relation: {
    createError: (typed: string) => `Couldn’t add ${quote(typed)}.`,
    open: (name: string) => `Open ${name}`,
    remove: (name: string) => `Remove ${name}`,
  },

  page: {
    notFoundTitle: "Not Found",
    notFound: (type: Noun) => `${type.title.one} Not Found`,
    notFoundBody: "It may have been deleted, or the link may be old.",
    backTo: (label: string) => `Back to ${label}`,
    loadFieldsError: (type: Noun) => common.loadError(`${type.title.one} ${field.title.many}`),
    createError: (type: Noun) => `Couldn’t save the ${type.sentence.one}.`,
    new: (type: Noun) => `New ${type.title.one}`,
    detailsTitle: "Details",
    noRole: `No ${role.title.one}`,
  },

  delete: {
    confirmTitle: (oneLine: string) => `Delete ${quote(oneLine)}?`,
    action: (type: Noun) => `Delete ${type.title.one}`,
    error: (name: string) => `Couldn’t delete ${quote(name)}.`,
    duplicate: (type: Noun) => `Duplicate ${type.title.one}`,
    duplicateError: (name: string) => `Couldn’t duplicate ${quote(name)}.`,
    // `going` holds counted names ("2 applications"); one record reads "Its application".
    deletedToo: (one: boolean, going: readonly string[]) => `${one ? "Its" : "Their"} ${list(going, "and")} will be deleted too.`,
    removedFromOne: (n: number) => `It will also be removed from ${count(n, record.sentence)}.`,
    removedFromMany: `They will also be removed from the ${record.sentence.many} that link to them.`,
  },

  applications: {
    empty: `No ${application.sentence.many}`,
  },

  stageHistory: {
    add: "Add Entry",
    addTooltip: "Add Entry",
    addTitle: "New Entry",
    editTitle: "Edit Entry",
    // The New Entry and Edit Entry sheets.
    description: `Which ${stage.sentence.one} the ${application.sentence.one} entered, and when.`,
    soFar: (length: string) => `${length} so far`,
    editEntry: (stageName: string, day: string, length: string) => `Edit ${stageName}, ${day}, ${length}`,
    stagePlaceholder: "Choose",
    date: common.date,
    adding: "Adding…",
    addError: "Couldn’t add the entry.",
    deleteError: "Couldn’t delete the entry.",
    onlyEntry: `${article(application.sentence.one, { start: true })} ${application.sentence.one} always has ${article(stage.sentence.one)} ${stage.sentence.one}, so its only entry can’t be deleted.`,
    currentStage: `This is the current ${stage.sentence.one}.`,
    futureError: (label: string) => `${label} can’t be in the future.`,
    notObjectError: "An entry must be a set of named values.",
  },

  links: {
    add: (names: Noun) => `Add ${names.title.one}`,
    edit: (oneLine: string) => `Edit ${oneLine}`,
    linkError: (name: string) => `Couldn’t add ${quote(name)}.`,
    removeError: (name: string) => `Couldn’t remove ${quote(name)}.`,
    // A list with its own name (Hiring Role) reads as that; the plain Role list reads with the side it belongs to.
    roleLabel: (list: Noun, side: Noun) => (list.title.one === role.title.one ? `${side.title.one} ${role.title.one}` : list.title.one),
    roleOptionError: (what: Noun) => `${what.title.one} must be one of its options.`,
    sideBothError: (label: string) => `${label} must be an existing or a new ${record.sentence.one}, not both.`,
    sideExistingError: (label: string) => `${label} must be an existing ${record.sentence.one}.`,
    notObjectError: `${article(link.sentence.one, { start: true })} ${link.sentence.one} must be a set of named values.`,
    // The edit sheet of a Contact's link to an Organization, and of a Contact's link to an Application.
    organizationDescription: `The ${contact.sentence.one}’s ${role.sentence.one} at this ${organization.sentence.one}.`,
    applicationDescription: `The ${contact.sentence.one}’s ${role.sentence.one} in this ${application.sentence.one}.`,
  },

  mentions: {
    title: "Mentioned In",
    loadError: common.loadError(mention.title.many),
  },
} as const;
