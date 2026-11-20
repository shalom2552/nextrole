import { common } from "./common.js";
import { article, count, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { field, record, option, value, list } = terms;

// The words of a field's settings, which the field sheet, its errors and the change labels share.
const settings = {
  label: common.name,
  kind: terms.fieldType.title.one,
  showInTable: "Show in Table",
  list: list.title.one,
  target: "Links To",
  several: "Allow Multiple",
  time: "Include Time",
  min: "Min",
  max: "Max",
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
    relation: "Relation",
    salary: "Salary",
    richText: "Rich Text",
  },
  settings,
  // What a field sheet row says under its label, for the settings whose label does not say what they do.
  settingDescriptions: {
    showInTable: "Shows as a column unless a view hides it.",
    several: `Each ${record.sentence.one} can have more than one.`,
    min: "The lowest number allowed. Leave empty for no limit.",
    max: "The highest number allowed. Leave empty for no limit.",
  },
  // "List: Work Modes", "Relation: Organizations".
  kindWith: (kind: string, detail: string) => `${kind}: ${detail}`,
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
    severalOnOff: `${settings.several} must be on or off.`,
    timeOnOff: `${settings.time} must be on or off.`,
    minNumber: `${settings.min} must be a number, or empty.`,
    maxNumber: `${settings.max} must be a number, or empty.`,
    maxBelowMin: `${settings.max} can’t be less than ${settings.min}.`,
  },

  value: {
    required: common.requiredError,
    mustBeText: (label: string) => `${label} must be text.`,
    mustBeNumber: (label: string) => `${label} must be a number.`,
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
  },

  salary: {
    amountAndPeriod: (label: string) => `${label} must be an amount and a period.`,
    // `words` are the period names in running text, joined with "or".
    period: (label: string, words: string) => `${label} must be ${words}.`,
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
    // The count is in the view's body.
    changeAndClear: "Change",
    newType: `New ${terms.fieldType.title.one}`,
    checking: "Checking…",
    checkError: `Couldn’t Check ${value.title.many}`,
    becomeOptions: `Its ${value.sentence.many} will become ${option.sentence.many}.`,
    nothingLost: `No ${value.sentence.many} will be lost.`,
    clearedTitle: (cleared: number) => `${count(cleared, value.sentence)} will be cleared.`,
    clearedLabel: `${value.title.many} to Clear`,
    // `label` is the field's, as the view's title names it.
    saveError: (label: string) => `Couldn’t change ${quote(label)}.`,
  },

  sheet: {
    // A field's label is the user's text.
    changeTitle: (label: string) => `Change ${quote(label)}`,
    // How many records have a value in the field: "4 filled".
    filled: (n: number) => `${n} filled`,
    deleteButton: `${common.delete} ${field.title.one}`,
    fallbackTitle: field.title.one,
    builtInLabel: terms.builtIn.title,
    builtInField: `${terms.builtIn.title} ${field.title.one}`,
    // A custom field's sheet: `type` is the record type it belongs to.
    description: (type: Noun) => `Changes apply to every ${type.sentence.one}.`,
    builtInDescription: `${article(terms.builtIn.sentence, { start: true })} ${terms.builtIn.sentence} ${field.sentence.one} can’t be changed or deleted.`,
    gone: `This ${field.sentence.one} was deleted.`,
  },

  rows: {
    loadError: common.loadError(field.title.many),
    newLabel: `New ${field.title.one}`,
    shownInTable: "Shown in Table",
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
