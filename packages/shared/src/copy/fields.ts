import { common } from "./common.js";
import { article, count, list as listOf, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { field, record, option, value, list } = terms;

const settings = {
  label: common.name,
  kind: terms.fieldType.title.one,
  showInTable: "Show in Table",
  showOnCards: "Show on Cards",
  showOnCalendar: "Show on Calendar",
  list: list.title.one,
  target: "Links To",
  several: "Allow Multiple",
  time: "Include Time",
  min: "Min",
  max: "Max",
  done: "Marks Done",
} as const;

export const fields = {
  types: {
    text: "Text",
    longText: "Long Text",
    number: "Number",
    date: common.date,
    checkbox: "Checkbox",
    url: "URL",
    email: common.email,
    phone: common.phone,
    list: terms.select.title,
    relation: record.title.many,
    salary: "Salary",
    followUp: "Date and Note",
    reminder: "Date, Time, and Repeat",
    richText: "Rich Text",
  },
  settings,
  settingDescriptions: {
    showInTable: "Shows as a column unless a view hides it.",
    showOnCards: "Shows on board cards by default.",
    showOnCalendar: "Shows its dates on the Calendar.",
    several: `Each ${record.sentence.one} can have more than one.`,
    min: "The lowest number allowed. Leave empty for no limit.",
    max: "The highest number allowed. Leave empty for no limit.",
    done: `Choosing this ${option.sentence.one} marks the ${terms.task.sentence.one} done.`,
  },
  doneTakenFrom: (label: string) => `${label} no longer marks done.`,
  kindWith: (kind: string, detail: string) => `${kind}: ${detail}`,
  automaticKind: (kind: string) => `${kind} (Automatic)`,
  yes: "Yes",

  errors: {
    mustBeObject: `${article(field.sentence.one, { start: true })} ${field.sentence.one} must be a set of named values.`,
    recordMustBeObject: `${article(record.sentence.one, { start: true })} ${record.sentence.one} must be a set of named values.`,
    nameRequired: common.requiredError(settings.label),
    nameSubject: settings.label,
    nameTaken: common.nameTakenError(field),
    pickType: `Choose ${article(terms.fieldType.sentence.one)} ${terms.fieldType.sentence.one}.`,
    pickList: `Choose ${article(list.sentence.one)} ${list.sentence.one}.`,
    unknownSetting: (key: string) => `Unknown ${field.sentence.one} setting ${quote(key)}.`,
    unknownField: (key: string) => `Unknown ${field.sentence.one} ${quote(key)}.`,
    showInTableOnOff: `${settings.showInTable} must be on or off.`,
    showOnCardsOnOff: `${settings.showOnCards} must be on or off.`,
    showOnCalendarOnOff: `${settings.showOnCalendar} must be on or off.`,
    severalOnOff: `${settings.several} must be on or off.`,
    timeOnOff: `${settings.time} must be on or off.`,
    minNumber: `${settings.min} must be a number, or empty.`,
    maxNumber: `${settings.max} must be a number, or empty.`,
    maxBelowMin: `${settings.max} can’t be less than ${settings.min}.`,
    doneOption: `${settings.done} must name ${article(option.sentence.one)} ${option.sentence.one}.`,
    doneNewList: `${settings.done} needs a saved ${list.sentence.one}.`,
    doneGone: `That ${option.sentence.one} doesn’t exist. ${common.reload}`,
    doneSeveral: `Turn off ${settings.several} first.`,
    doneTasksOnly: `${settings.done} is only for ${terms.task.title.many}.`,
  },

  value: {
    required: common.requiredError,
    mustBeText: (label: string) => `${label} must be text.`,
    mustBeNumber: (label: string) => `${label} must be a number.`,
    wholeNumber: (label: string) => `${label} must be a whole number.`,
    between: (label: string, min: number, max: number) => `${label} must be a number from ${min} to ${max}.`,
    atLeast: (label: string, min: number) => `${label} must be ${min} or more.`,
    atMost: (label: string, max: number | string | undefined) => `${label} must be ${max} or less.`,
    dateTime: (label: string) => `${label} must be a date and time.`,
    date: (label: string) => `${label} must be a date.`,
    checked: (label: string) => `${label} must be checked or not checked.`,
    url: (label: string) => `${label} must be a web address, like https://example.com.`,
    email: (label: string) => `${label} must be an email address, like name@example.com.`,
    phone: (label: string) => `${label} must be a phone number, like +1 555 123 4567.`,
    oneOption: (label: string) => `${label} must be one of its ${option.sentence.many}.`,
    optionList: (label: string) => `${label} must be a list of ${option.sentence.many}.`,
    optionTwice: (label: string) => `${label} has the same ${option.sentence.one} twice.`,
    oneRecord: (label: string) => `${label} must be ${article(record.sentence.one)} ${record.sentence.one}.`,
    recordList: (label: string) => `${label} must be a list of ${record.sentence.many}.`,
    recordTwice: (label: string) => `${label} has the same ${record.sentence.one} twice.`,
    weekdayList: (label: string) => `${label} must be a list of days of the week.`,
    weekdayTwice: (label: string) => `${label} has the same day twice.`,
    fixedChoice: (label: string, choices: readonly string[]) => `${label} must be ${listOf(choices, "or")}.`,
    computed: (label: string) => `${label} can’t be set. It’s worked out from other ${value.sentence.many}.`,
  },

  salary: {
    amountAndPeriod: (label: string) => `${label} must be an amount and a period.`,
    period: (label: string, words: string) => `${label} must be ${words}.`,
  },

  dayTime: {
    timedOnOff: (label: string) => `${label} must say whether it has a time.`,
    timeNeedsDate: (label: string) => `${label} needs a date for its time.`,
    timeLabel: (label: string) => `${label} Time`,
  },

  reminder: {
    shape: (label: string) => `${label} must be a date, with an optional time and repeat.`,
    needsDate: (label: string) => `${label} needs a date for its repeat.`,
    untilNeedsRepeat: (label: string) => `${label} needs a repeat to end.`,
    untilBeforeDate: (label: string) => `${label} can’t end before its date.`,
    repeatLabel: (label: string) => `${label} Repeat`,
    daysLabel: (label: string) => `${label} Days`,
    anchorLabel: (label: string) => `${label} Day of the Month`,
    untilLabel: (label: string) => `${label} Ends`,
    everyLabel: (label: string) => `${label} Every`,
    next: (when: string) => `Next on ${when}`,
  },

  followUp: {
    shape: (label: string) => `${label} must be a date, with an optional time and note.`,
    noteNeedsDate: (label: string) => `${label} needs a date for its note.`,
    noteLabel: (label: string) => `${label} Note`,
  },

  choose: { placeholder: "Choose" },

  list: {
    newTitle: `New ${list.title.one}`,
    create: (typed: string) => `New ${list.title.one} ${quote(typed)}`,
    placeholder: "Choose",
    loadError: common.loadError(list.title.many),
    nameLabel: `${list.title.one} Name`,
    editFooter: `Edit ${list.title.one}`,
  },

  convert: {
    saveLabel: common.save,
    changeTypeLabel: `Change ${terms.fieldType.title.one}`,
    changeAndClear: "Change",
    newType: `New ${terms.fieldType.title.one}`,
    checking: "Checking…",
    checkError: `Couldn’t Check ${value.title.many}`,
    becomeOptions: `Its ${value.sentence.many} will become ${option.sentence.many}.`,
    nothingLost: `No ${value.sentence.many} will be lost.`,
    clearedTitle: (cleared: number) => `${count(cleared, value.sentence)} will be cleared.`,
    clearedLabel: `${value.title.many} to Clear`,
    saveError: (label: string) => `Couldn’t change ${quote(label)}.`,
  },

  sheet: {
    changeTitle: (label: string) => `Change ${quote(label)}`,
    filled: (n: number) => `${n} filled`,
    deleteButton: `${common.delete} ${field.title.one}`,
    fallbackTitle: field.title.one,
    builtInLabel: terms.builtIn.title,
    builtInField: `${terms.builtIn.title} ${field.title.one}`,
    description: (type: Noun) => `Changes apply to every ${type.sentence.one}.`,
    builtInDescription: `${article(terms.builtIn.sentence, { start: true })} ${terms.builtIn.sentence} ${field.sentence.one} can’t be changed or deleted.`,
    gone: `This ${field.sentence.one} was deleted.`,
  },

  rows: {
    loadError: common.loadError(field.title.many),
    countsLoadError: common.loadError("Filled Counts"),
    newLabel: `New ${field.title.one}`,
    shownInTable: "Shown in Table",
    shownOnCards: "Shown on Cards",
  },

  boundError: "Enter a number.",

  newField: {
    title: `New ${field.title.one}`,
    description: `Choose what the ${field.sentence.one} holds. You can change its ${terms.fieldType.sentence.one} later.`,
    createError: `Couldn’t add the ${field.sentence.one}.`,
    creating: "Adding…",
    create: common.add,
  },

  deleteError: (label: string) => `Couldn’t delete ${quote(label)}.`,
} as const;
