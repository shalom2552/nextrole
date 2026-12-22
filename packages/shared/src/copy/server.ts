import { common, type OptionUserCounts, optionHolders } from "./common.js";
import { fields } from "./fields.js";
import { article, capitalized, count, list as joined, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";
import { showChoices } from "../dashboard/show.js";
import { importLimitMegabytes } from "../data.js";
import { app } from "./app.js";

const { builtIn, color, field, link, list, option, palette, record, recordType, value } = terms;

const { reload } = common;

const listChanges = { renamed: "renamed", deleted: "deleted" } as const;

export const server = {
  busyError: "The app is busy. Try again in a moment.",
  tooLargeError: "This is too long to save. Shorten it.",
  unreadableError: "The server couldn’t read the request.",
  notFoundError: common.notFoundError,
  crossSiteError: "Only the app can make changes.",
  pickRecordTypeError: `Choose ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
  unknownRecordTypeError: (value: string) => `Unknown ${recordType.sentence.one} ${quote(value)}.`,
  tooLongError: (label: string, max: number) => `${label} can be at most ${max.toLocaleString("en-US")} characters.`,
  richTextError: (label: string) => `${label} must be a rich text document.`,
  noTimeZoneError: "Name the time zone.",

  records: {
    noTypeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one}.`,
    noRecordError: (type: Noun) => `${type.title.one} not found.`,
    noDuplicateError: (type: Noun) => `${type.title.many} can’t be duplicated.`,
    archivedError: "The archived filter must be true or false.",
    optionGoneError: `A chosen ${option.sentence.one} doesn’t exist. ${reload}`,
    fieldGoneError: `${article(field.sentence.one, { start: true })} ${field.sentence.one} has changed. ${reload}`,
    relationGoneError: `A linked ${record.sentence.one} doesn’t exist. ${reload}`,
    requiredError: common.requiredError,
    endAfterStartError: (end: string, start: string) => `${end} must be after ${start}.`,
    seriesDayTaken: (type: Noun) => `This day of the series already has its own ${type.sentence.one}.`,
  },

  fields: {
    nameTakenError: fields.errors.nameTaken,
    timeZoneError: (zone: string) => `Unknown time zone ${quote(zone)}.`,
    weekStartError: (start: string) => `Unknown week start ${quote(start)}.`,
    lostError: `The ${value.sentence.many} to clear must be the list the preview returned.`,
    pickListError: `The chosen ${list.sentence.one} doesn’t exist. ${reload}`,
    notFoundError: `${field.title.one} not found.`,
    orderError: `The ${field.sentence.one} order must be a list of ${field.sentence.one} IDs.`,
    goneError: `This ${field.sentence.one} doesn’t exist. ${reload}`,
    orderStaleError: `${field.title.many} were changed. ${reload}`,
    lossesChangedError: (lost: number) => `${value.title.many} were changed. This change now clears ${count(lost, value.sentence)}. Review and try again.`,
  },

  links: {
    recordGoneError: `A chosen ${record.sentence.one} doesn’t exist. ${reload}`,
    alreadyLinkedError: "It’s already added.",
    selfLinkError: (type: Noun) => `${article(type.sentence.one, { start: true })} ${type.sentence.one} can’t link to itself.`,
    oneSideError: (sides: readonly string[]) =>
      `Name either ${joined(
        sides.map((name) => `${article(name)} ${name}`),
        "or",
      )}.`,
    noLinkError: `${link.title.one} not found.`,
  },

  notifications: {
    filterError: "Unknown notifications filter.",
    itemsError: "Name the notifications to change.",
    noChangeError: "Say what to change.",
  },

  push: {
    bodyError: "Send a push subscription.",
    endpointError: "Push endpoint must use HTTPS.",
    endpointTooLongError: "Push endpoint is too long.",
    keysError: "Push subscription keys are missing.",
    p256dhError: "Push key “p256dh” is unreadable.",
    authError: "Push key “auth” is unreadable.",
  },

  goals: {
    dayError: "Name a day as a date (YYYY-MM-DD).",
    goneError: `This ${terms.goal.sentence.one} doesn’t exist. ${reload}`,
    noneThisWeekError: "Nothing counted this week to take off.",
  },
  views: {
    todayError: "Name today as a date (YYYY-MM-DD).",
    showError: `Name show as ${joined(showChoices.map(String), "or")}.`,
  },

  dated: {
    dayError: "Name from and to as dates (YYYY-MM-DD).",
    orderError: "End the range on or after its first day.",
    lengthError: (max: number) => `Ask for at most ${max} days at a time.`,
  },

  externalCalendar: {
    bodyError: "Send a calendar address.",
    urlRequiredError: "Paste an iCal address.",
    urlFormatError: "Use an https or webcal address.",
    urlTooLongError: "The calendar address is too long.",
    urlPrivateError: "Use a public internet address.",
    nameTypeError: "Name must be text.",
    nameTooLongError: (max: number) => `Name can be at most ${max} characters.`,
    notFoundError: "This calendar doesn’t exist.",
    duplicateError: "That calendar is already connected.",
    unreachableError: "Couldn’t reach that calendar.",
    timeoutError: "The calendar took too long to reply.",
    httpError: (status: number) => `The calendar server returned ${status}.`,
    tooLargeError: "The calendar file is too large.",
    parseError: "That address isn’t an iCal feed.",
    redirectError: "Too many redirects from that address.",
    redirectUrlError: "The calendar sent a broken redirect.",
  },

  occurrences: {
    dayError: "Name the day as a date (YYYY-MM-DD).",
    scopeError: "Name the scope as day, after or all.",
    notOccurrenceError: "That day isn’t part of the series.",
    deletedError: "That day was deleted.",
    repeatError: `The repeat can’t change on one ${terms.block.sentence.one} alone.`,
    pastError: "A past day can change only on its own.",
    wholeError: (label: string) => `${label} can change only on every day of a repeating ${terms.block.sentence.one}, not on one day alone.`,
    wholeOnlyError: (label: string) => `${label} can’t be sent as a series-wide change on one day.`,
    routineError: `Change ${terms.routineBlock.sentence.many} in the ${terms.planner.sentence}.`,
  },

  routine: {
    clockError: (label: string) => `${label} must be a time like 09:00.`,
    daysError: (label: string) => `${label} must be weekdays from 0 to 6.`,
    noDaysError: (label: string) => `${label} must include at least one weekday.`,
    lengthError: "Start and end can’t be the same time.",
    goneError: `This ${terms.routineBlock.sentence.one} doesn’t exist. ${reload}`,
    endedError: `This ${terms.routineBlock.sentence.one} has ended. ${reload}`,
  },

  followUps: {
    recordsError: `Name the ${record.sentence.many} as a list.`,
    refError: `Name each ${record.sentence.one} by its type and ID.`,
    noFollowUpError: (type: Noun) => `${capitalized(type.sentence.many)} have no ${terms.followUp.sentence.one}.`,
    idError: (id: string) => `${quote(id)} isn’t ${article(record.sentence.one)} ${record.sentence.one} ID.`,
  },

  mentions: { toError: `Name the ${record.sentence.one} by its ID to list its mentions.` },

  optionLists: {
    noListError: (slug: string) => `${list.title.one} ${quote(slug)} not found.`,
    builtInError: (how: keyof typeof listChanges) => `${article(builtIn.sentence, { start: true })} ${builtIn.sentence} ${list.sentence.one} can’t be ${listChanges[how]}.`,
    changedError: (name: string) => `${name} was changed. ${reload}`,
    noOptionError: `${option.title.one} not found.`,
    listGoneError: `This ${list.sentence.one} doesn’t exist. ${reload}`,
    paletteEmptyError: `Add ${article(color.sentence.one)} ${color.sentence.one} under ${palette.sentence} in ${terms.fieldsAndLists.title}.`,
    colorGoneError: `A chosen ${color.sentence.one} isn’t in ${palette.sentence}. ${reload}`,
    notClearableError: (name: string) => `${quote(name)} can’t be cleared. Choose what replaces it.`,
    inUseError: (name: string, users: OptionUserCounts) =>
      optionHolders(users) > 0 || !users.history
        ? `${common.optionUsersUse(users)} ${quote(name)}. Choose what replaces it.`
        : `${capitalized(terms.stageHistory.sentence)} names ${quote(name)}. Choose what replaces it.`,
    optionsDeletedError: (option: Noun) => `Some ${option.sentence.many} were deleted. ${reload}`,
    optionsAddedError: (option: Noun) => `Some ${option.sentence.many} were added. ${reload}`,
    listInUseError: (title: string, users: readonly string[]) => `${quote(title)} is used by ${joined(users, "and")}.`,
    fieldOfType: (label: string, type: Noun) => `${label} (${type.title.many})`,
  },

  data: {
    notJsonError: "This file can’t be read.",
    notExportError: `This file isn’t ${article(app.appName)} ${app.appName} export.`,
    formatError: `This export is from another version of ${app.appName}.`,
    tooLargeError: `The file is over ${importLimitMegabytes} MB.`,
    tableError: (name: string) => `Unknown table ${quote(name)}.`,
    rowsError: (name: string) => `Table ${quote(name)} must be a list of rows.`,
    rowIdError: (name: string) => `A row in ${quote(name)} has no valid ID.`,
    foreignKeyError: (name: string) => `A row in ${quote(name)} points at a missing row.`,
    notNullError: (name: string) => `A row in ${quote(name)} is missing a value.`,
    checkError: (name: string) => `A row in ${quote(name)} has a value out of range.`,
    uniqueError: (name: string) => `Two rows in ${quote(name)} repeat a unique value.`,
    valueError: (name: string) => `A row in ${quote(name)} has a value of the wrong type.`,
  },

  search: {
    typeError: (slug: string) => `${quote(slug)} isn’t ${article(recordType.sentence.one)} ${recordType.sentence.one} you can search.`,
    limitError: "The search limit must be a whole number from 1.",
    offsetError: "The search offset must be a whole number from 0.",
  },

  stageHistory: {
    entryGoneError: `This ${terms.stageHistoryEntry.sentence.one} doesn’t exist. ${reload}`,
    lastEntryError: `It’s the only ${terms.stageHistoryEntry.sentence.one}.`,
  },
} as const;
