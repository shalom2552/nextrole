import { common } from "./common.js";
import { fields } from "./fields.js";
import { article, capitalized, count, list as joined, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { application, builtIn, color, field, link, list, option, palette, record, recordType, stage, value } = terms;

const reloadAndRetry = "Reload and try again.";
const reloadPage = "Reload the page.";

const listChanges = { renamed: "renamed", deleted: "deleted" } as const;

// What the api answers on its own: refusals of a request, by the place that refuses it. Each says exactly what was
// wrong, so a rare bug can be found from its message; two checks never share one text.
export const server = {
  busyError: "The app is busy. Try again in a moment.",
  tooLargeError: "This is too long to save. Shorten it and try again.",
  // Fastify's own refusal of a request it couldn't parse or that its schema refuses (bad JSON, a wrong content type).
  unreadableError: "The server couldn’t read the request.",
  notFoundError: common.notFoundError,
  crossSiteError: "Changes can be made only from the app itself.",
  pickRecordTypeError: `Choose ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
  // `value` is the type as the query gave it.
  unknownRecordTypeError: (value: string) => `Unknown ${recordType.sentence.one} ${quote(value)}.`,
  // `label` names the field: "Name can be at most 200 characters."
  tooLongError: (label: string, max: number) => `${label} can be at most ${max.toLocaleString("en-US")} characters.`,
  richTextError: (label: string) => `${label} must be a rich text document.`,

  records: {
    // `slug` is the type as the url gave it.
    noTypeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
    noRecordError: (type: Noun) => `${type.title.one} not found.`,
    noDuplicateError: (type: Noun) => `${type.title.many} can’t be duplicated.`,
    // An id from a stale page or a broken client may have been deleted or never made, so each refusal of a missing
    // thing says it doesn’t exist, which holds either way.
    optionGoneError: `A chosen ${option.sentence.one} doesn’t exist. ${reloadAndRetry}`,
    fieldGoneError: `${article(field.sentence.one, { start: true })} ${field.sentence.one} doesn’t exist or was changed. ${reloadAndRetry}`,
    relationGoneError: `A linked ${record.sentence.one} doesn’t exist or isn’t the right type. ${reloadAndRetry}`,
    requiredError: common.requiredError,
  },

  fields: {
    nameTakenError: fields.errors.nameTaken,
    // `zone` is the value as the request gave it.
    timeZoneError: (zone: string) => `Unknown time zone ${quote(zone)}.`,
    lostError: `The ${value.sentence.many} to clear must be the list the preview returned.`,
    // A picked list that is not there: deleted since the page loaded, or never made.
    pickListError: `The chosen ${list.sentence.one} doesn’t exist. ${reloadAndRetry}`,
    notFoundError: `${field.title.one} not found.`,
    orderError: `The ${field.sentence.one} order must be a list of ${field.sentence.one} IDs.`,
    goneError: `This ${field.sentence.one} doesn’t exist. ${reloadPage}`,
    orderStaleError: `${field.title.many} were changed. ${reloadAndRetry}`,
    lossesChangedError: (lost: number) => `${value.title.many} were changed. This change now clears ${count(lost, value.sentence)}. Review and try again.`,
  },

  links: {
    recordGoneError: `A chosen ${record.sentence.one} doesn’t exist. ${reloadAndRetry}`,
    alreadyLinkedError: (first: string, second: string) => `${quote(first)} is already added to ${quote(second)}.`,
    // `sides` are the code names of a link's two sides, as the query takes them.
    oneSideError: (sides: readonly string[]) => `Name either ${joined(sides.map((name) => `${article(name)} ${name}`), "or")}.`,
    noLinkError: `${link.title.one} not found.`,
  },

  mentions: { toError: `Name the ${record.sentence.one} by its ID to list its mentions.` },

  optionLists: {
    // `slug` is the list as the url gave it.
    noListError: (slug: string) => `${list.title.one} ${quote(slug)} not found.`,
    builtInError: (how: keyof typeof listChanges) => `${article(builtIn.sentence, { start: true })} ${builtIn.sentence} ${list.sentence.one} can’t be ${listChanges[how]}.`,
    // `name` is the list's name as a change label gives it.
    changedError: (name: string) => `${name} was changed. ${reloadAndRetry}`,
    noOptionError: `${option.title.one} not found.`,
    listGoneError: `This ${list.sentence.one} doesn’t exist. ${reloadPage}`,
    paletteEmptyError: `Add ${article(color.sentence.one)} ${color.sentence.one} under ${palette.sentence} in ${terms.fieldsAndLists.title} first.`,
    colorGoneError: `A chosen ${color.sentence.one} isn’t in ${palette.sentence}. ${reloadAndRetry}`,
    notClearableError: (option: Noun, name: string) => `${capitalized(option.sentence.one)} ${quote(name)} can’t be cleared from ${record.sentence.many}. Choose what replaces it.`,
    inUseError: (option: Noun, name: string, users: { records: number; links: number }) =>
      `${capitalized(option.sentence.one)} ${quote(name)} is used by ${common.optionUsers(users)}. Choose what replaces it.`,
    optionsDeletedError: (option: Noun) => `Some ${option.sentence.many} were deleted. ${reloadAndRetry}`,
    optionsAddedError: (option: Noun) => `Some ${option.sentence.many} were added. ${reloadAndRetry}`,
    // `users` name the fields that hold the list, each from fieldOfType. Follows "Couldn’t delete the list." in the app.
    listInUseError: (title: string, users: readonly string[]) => `${quote(title)} is used by ${joined(users, "and")}.`,
    fieldOfType: (label: string, type: Noun) => `${label} (${type.title.many})`,
  },

  search: {
    // `slug` is the type as the query gave it.
    typeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one} you can search.`,
    limitError: "The search limit must be a whole number from 1.",
    offsetError: "The search offset must be a whole number from 0.",
  },

  stageHistory: {
    entryGoneError: `This ${terms.stageHistoryEntry.sentence.one} doesn’t exist. ${reloadPage}`,
    lastEntryError: `${article(application.sentence.one, { start: true })} ${application.sentence.one} always has ${article(stage.sentence.one)} ${stage.sentence.one}, so its only ${terms.stageHistoryEntry.sentence.one} can’t be deleted.`,
  },
} as const;
