import { common } from "./common.js";
import { fields } from "./fields.js";
import { article, capitalized, count, list as joined, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { application, builtIn, color, field, link, list, option, palette, record, recordType, stage, value } = terms;

const reloadAndRetry = "Reload and try again.";
const reloadPage = "Reload the page.";

const listChanges = { renamed: "renamed", deleted: "deleted" } as const;

export const server = {
  busyError: "The app is busy. Try again in a moment.",
  tooLargeError: "This is too long to save. Shorten it and try again.",
  unreadableError: "The server couldn’t read the request.",
  notFoundError: common.notFoundError,
  crossSiteError: "Changes can be made only from the app itself.",
  pickRecordTypeError: `Choose ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
  unknownRecordTypeError: (value: string) => `Unknown ${recordType.sentence.one} ${quote(value)}.`,
  tooLongError: (label: string, max: number) => `${label} can be at most ${max.toLocaleString("en-US")} characters.`,
  richTextError: (label: string) => `${label} must be a rich text document.`,

  records: {
    noTypeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
    noRecordError: (type: Noun) => `${type.title.one} not found.`,
    noDuplicateError: (type: Noun) => `${type.title.many} can’t be duplicated.`,
    optionGoneError: `A chosen ${option.sentence.one} doesn’t exist. ${reloadAndRetry}`,
    fieldGoneError: `${article(field.sentence.one, { start: true })} ${field.sentence.one} doesn’t exist or was changed. ${reloadAndRetry}`,
    relationGoneError: `A linked ${record.sentence.one} doesn’t exist or isn’t the right type. ${reloadAndRetry}`,
    requiredError: common.requiredError,
  },

  fields: {
    nameTakenError: fields.errors.nameTaken,
    timeZoneError: (zone: string) => `Unknown time zone ${quote(zone)}.`,
    lostError: `The ${value.sentence.many} to clear must be the list the preview returned.`,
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
    oneSideError: (sides: readonly string[]) => `Name either ${joined(sides.map((name) => `${article(name)} ${name}`), "or")}.`,
    noLinkError: `${link.title.one} not found.`,
  },

  mentions: { toError: `Name the ${record.sentence.one} by its ID to list its mentions.` },

  optionLists: {
    noListError: (slug: string) => `${list.title.one} ${quote(slug)} not found.`,
    builtInError: (how: keyof typeof listChanges) => `${article(builtIn.sentence, { start: true })} ${builtIn.sentence} ${list.sentence.one} can’t be ${listChanges[how]}.`,
    changedError: (name: string) => `${name} was changed. ${reloadAndRetry}`,
    noOptionError: `${option.title.one} not found.`,
    listGoneError: `This ${list.sentence.one} doesn’t exist. ${reloadPage}`,
    paletteEmptyError: `Add ${article(color.sentence.one)} ${color.sentence.one} under ${palette.sentence} in ${terms.fieldsAndLists.title} first.`,
    colorGoneError: `A chosen ${color.sentence.one} isn’t in ${palette.sentence}. ${reloadAndRetry}`,
    notClearableError: (option: Noun, name: string) => `${capitalized(option.sentence.one)} ${quote(name)} can’t be cleared from ${record.sentence.many}. Choose what replaces it.`,
    inUseError: (option: Noun, name: string, users: { records: number; links: number; history?: number }) => {
      const used = users.records + users.links > 0 || !users.history ? [`used by ${common.optionUsers(users)}`] : [];
      const named = users.history ? [`named in the ${terms.stageHistory.sentence} of ${count(users.history, record.sentence)}`] : [];
      return `${capitalized(option.sentence.one)} ${quote(name)} is ${joined([...used, ...named], "and")}. Choose what replaces it.`;
    },
    optionsDeletedError: (option: Noun) => `Some ${option.sentence.many} were deleted. ${reloadAndRetry}`,
    optionsAddedError: (option: Noun) => `Some ${option.sentence.many} were added. ${reloadAndRetry}`,
    listInUseError: (title: string, users: readonly string[]) => `${quote(title)} is used by ${joined(users, "and")}.`,
    fieldOfType: (label: string, type: Noun) => `${label} (${type.title.many})`,
  },

  search: {
    typeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one} you can search.`,
    limitError: "The search limit must be a whole number from 1.",
    offsetError: "The search offset must be a whole number from 0.",
  },

  stageHistory: {
    entryGoneError: `This ${terms.stageHistoryEntry.sentence.one} doesn’t exist. ${reloadPage}`,
    lastEntryError: `${article(application.sentence.one, { start: true })} ${application.sentence.one} always has ${article(stage.sentence.one)} ${stage.sentence.one}, so its only ${terms.stageHistoryEntry.sentence.one} can’t be deleted.`,
  },
} as const;
