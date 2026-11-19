import { common } from "./common.js";
import { count } from "./format.js";
import { terms } from "./terms.js";

const { field, record, option, value, list } = terms;

// "Name" as the field sheet and its errors say it, and the words of the settings the sheet and the change labels share.
const settings = {
  label: "Name",
  kind: terms.fieldType.title.one,
  showInTable: "Show in table",
  list: list.title.one,
  target: "Links to",
  several: "Allow multiple",
  time: "Include time",
  min: "Min",
  max: "Max",
} as const;

export const fields = {
  types: {
    text: "Text",
    longText: "Long text",
    number: "Number",
    date: "Date",
    checkbox: "Checkbox",
    url: "URL",
    email: "Email",
    phone: "Phone",
    list: terms.select.title,
    relation: "Relation",
    salary: "Salary",
    richText: "Rich text",
  },
  settings,
  // "Select: Work mode", "Relation: Organizations".
  kindWith: (kind: string, detail: string) => `${kind}: ${detail}`,
  yes: "Yes",
  // The label of the stand-in field a stored value is checked against.
  standInLabel: value.title.one,

  errors: {
    mustBeObject: `A ${field.sentence.one} must be an object.`,
    recordMustBeObject: `A ${record.sentence.one} must be an object.`,
    nameRequired: common.requiredError(settings.label),
    nameSubject: settings.label,
    nameTaken: common.nameTakenError(field),
    pickType: `Pick a ${terms.fieldType.sentence.one}.`,
    pickList: `Pick a ${list.sentence.one}.`,
    unknownSetting: (key: string) => `Unknown setting: ${key}.`,
    unknownField: (key: string) => `Unknown ${field.sentence.one}: ${key}.`,
    showInTableOnOff: `${settings.showInTable} must be on or off.`,
    severalOnOff: `${settings.several} must be on or off.`,
    timeOnOff: `${settings.time} must be on or off.`,
    minNumber: `${settings.min} must be a number or empty.`,
    maxNumber: `${settings.max} must be a number or empty.`,
    maxBelowMin: `${settings.max} can't be below ${settings.min}.`,
  },

  value: {
    required: common.requiredError,
    mustBeText: (label: string) => `${label} must be text.`,
    mustBeNumber: (label: string) => `${label} must be a number.`,
    between: (label: string, min: number, max: number) => `${label} must be between ${min} and ${max}.`,
    atLeast: (label: string, min: number) => `${label} must be at least ${min}.`,
    atMost: (label: string, max: number | string | undefined) => `${label} must be at most ${max}.`,
    dateTime: (label: string) => `${label} must be a date and time.`,
    date: (label: string) => `${label} must be a date.`,
    checked: (label: string) => `${label} must be checked or not.`,
    url: (label: string) => `${label} must be a web address like https://example.com.`,
    email: (label: string) => `${label} must be an email address like name@example.com.`,
    phone: (label: string) => `${label} must be a phone number like +1 555 123 4567.`,
    oneOption: (label: string) => `${label} must be one of its ${option.sentence.many}.`,
    optionList: (label: string) => `${label} must be a list of ${option.sentence.many}.`,
    optionTwice: (label: string) => `${label} has the same ${option.sentence.one} twice.`,
    oneRecord: (label: string) => `${label} must be a ${record.sentence.one}.`,
    recordList: (label: string) => `${label} must be a list of ${record.sentence.many}.`,
    recordTwice: (label: string) => `${label} has the same ${record.sentence.one} twice.`,
  },

  salary: {
    amountAndPeriod: (label: string) => `${label} must be an amount and a period.`,
    // `words` are the period names, lowercased by the caller (they are a fixed list's labels), joined with "or".
    period: (label: string, words: string) => `${label} must be ${words}.`,
  },

  choose: { placeholder: "Choose" },

  list: {
    newTitle: `New ${list.sentence.one}`,
    placeholder: `Choose a ${list.sentence.one}`,
    loadError: `Couldn't load your ${list.sentence.many}.`,
    nameLabel: `${list.title.one} name`,
    editFooter: `Edit ${list.sentence.one}`,
  },

  convert: {
    saveLabel: common.save,
    changeTypeLabel: `Change ${terms.fieldType.sentence.one}`,
    changeAndClear: (cleared: number) => `Change and clear ${cleared}`,
    newType: `New ${terms.fieldType.sentence.one}`,
    checking: "Checking…",
    checkError: "Couldn't check what would be cleared",
    becomeOptions: `Its ${value.sentence.many} become ${option.sentence.many}.`,
    nothingLost: `No ${value.sentence.many} will be lost.`,
    clearedTitle: (cleared: number) => `${count(cleared, value.sentence)} will be cleared`,
    clearedLabel: `${value.title.many} to clear`,
  },

  sheet: {
    changeTitle: (label: string) => `Change “${label}”`,
    filled: "filled",
    deleteButton: `${common.delete} ${field.sentence.one}`,
    fallbackTitle: field.title.one,
    builtInLabel: terms.builtIn.title,
    builtInField: `${terms.builtIn.title} ${field.sentence.one}`,
    builtInTooltip: `${terms.builtIn.title} ${field.sentence.one}. It can't be edited or deleted.`,
    gone: `This ${field.sentence.one} was deleted.`,
  },

  rows: {
    loadError: common.loadError(field.sentence.many),
    newLabel: `New ${field.sentence.one}`,
    shownInTable: "Shown in table",
  },

  boundError: "Enter a number.",

  newField: {
    title: `New ${field.sentence.one}`,
    createError: `Couldn't create ${field.sentence.one}.`,
    creating: "Creating…",
    create: `Create ${field.sentence.one}`,
  },

  deleteError: `Couldn't delete ${field.sentence.one}.`,
} as const;

