import { common } from "./common.js";
import { fields } from "./fields.js";
import { article, count, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { application, builtIn, color, field, link, list, option, palette, record, recordType, stage, stageHistoryEntry, value } = terms;

const reloadAndRetry = "Reload and try again.";

const listChanges = { renamed: "renamed", deleted: "deleted" } as const;

// What the api answers on its own: refusals of a request, by the place that refuses it.
export const server = {
  busyError: "The app is busy. Try again in a moment.",
  tooLargeError: "This is too long to save. Shorten it and try again.",
  notFoundError: common.notFoundError,
  crossSiteError: "Changes can only be made from the app itself.",
  pickRecordTypeError: `Pick a ${recordType.sentence.one}.`,
  // `label` names the field: "Name can be at most 200 characters."
  tooLongError: (label: string, max: number) => `${label} can be at most ${max.toLocaleString("en-US")} characters.`,
  richTextError: (label: string) => `${label} must be a rich-text document.`,

  records: {
    // `slug` is the type as the url gave it.
    noTypeError: (slug: string) => `There is no entity type ${slug}.`,
    noRecordError: (type: Noun) => `There is no such ${type.title.one}.`,
    noDuplicateError: (type: Noun) => `${type.title.many} cannot be duplicated.`,
    optionGoneError: `An ${option.sentence.one} was deleted since this page was loaded. ${reloadAndRetry}`,
    fieldGoneError: `A ${field.sentence.one} was deleted or changed since this page was loaded. ${reloadAndRetry}`,
    relationGoneError: `A linked ${record.sentence.one} was deleted since this page was loaded, or is not of the right type. ${reloadAndRetry}`,
    requiredError: common.requiredError,
  },

  fields: {
    nameTakenError: fields.errors.nameTaken,
    timeZoneError: "Unknown time zone.",
    lostError: "lost must be the list the preview returned.",
    pickListError: fields.errors.pickList,
    notFoundError: `${field.title.one} not found.`,
    orderError: "ids must be a list of field ids.",
    goneError: `This ${field.sentence.one} was deleted. Reload the page.`,
    orderStaleError: `${field.title.many} changed elsewhere. Reload the page.`,
    lossesChangedError: (lost: number) => `${value.title.many} changed. This change would now clear ${count(lost, value.sentence)}. Review and try again.`,
  },

  links: {
    recordGoneError: `A ${record.sentence.one} was deleted since this page was loaded. ${reloadAndRetry}`,
    alreadyLinkedError: (first: string, second: string) => `${quote(first)} is already linked to ${quote(second)}.`,
    // `sides` are the code names of a link's two sides, as the query takes them.
    oneSideError: (sides: readonly string[]) => `Name either ${sides.map((name) => `${article(name)} ${name}`).join(" or ")}.`,
    noLinkError: `There is no such ${link.sentence.one}.`,
  },

  mentions: { toError: "to must be a record id." },

  optionLists: {
    // `slug` is the list as the url gave it.
    noListError: (slug: string) => `There is no ${list.sentence.one} ${slug}.`,
    builtInError: (how: keyof typeof listChanges) => `${builtIn.title} ${list.sentence.many} can’t be ${listChanges[how]}.`,
    // `name` is the list's name as a change label gives it.
    changedError: (name: string) => `${name} changed since it was loaded. ${reloadAndRetry}`,
    noOptionError: `There is no such ${option.sentence.one}.`,
    listGoneError: `This ${list.sentence.one} was deleted. Reload the page.`,
    paletteEmptyError: `Add a ${color.sentence.one} to the ${palette.sentence} first.`,
    colorGoneError: `A ${color.sentence.one} was deleted from the ${palette.sentence} since this ${list.sentence.one} was loaded. ${reloadAndRetry}`,
    notClearableError: (option: Noun, name: string) => `${option.title.one} ${quote(name)} can't be cleared from ${record.sentence.many}. Choose what replaces it.`,
    inUseError: (option: Noun, name: string, users: { records: number; links: number }) =>
      `${option.title.one} ${quote(name)} is used by ${common.optionUsers(users)}. Choose what replaces it.`,
    optionsDeletedError: (option: Noun) => `Some ${option.sentence.many} were deleted since this ${list.sentence.one} was loaded. ${reloadAndRetry}`,
    optionsAddedError: (option: Noun) => `Some ${option.sentence.many} were added since this ${list.sentence.one} was loaded. ${reloadAndRetry}`,
    // `users` name the fields that hold the list, each from fieldOfType.
    listInUseError: (title: string, users: readonly string[]) => `Couldn’t delete ${quote(title)}: used by ${users.join(", ")}.`,
    fieldOfType: (label: string, type: Noun) => `${label} (${type.title.many})`,
  },

  search: {
    // `slug` is the type as the query gave it.
    typeError: (slug: string) => `${slug} is not a type you can search.`,
    limitError: "limit must be a whole number from 1.",
    offsetError: "offset must be a whole number from 0.",
  },

  stageHistory: {
    entryGoneError: `This ${stageHistoryEntry.title.one} was deleted. Reload the page.`,
    lastEntryError: `An ${application.title.one} always has a ${stage.title.one}, so its only ${stageHistoryEntry.title.one} can't be deleted.`,
  },
} as const;
