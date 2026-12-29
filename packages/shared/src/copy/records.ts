import { common } from "./common.js";
import { article, capitalized, count, dayForms, list, plural, quote } from "./format.js";
import type { InteractionDirection, InteractionKind, Repeat } from "../fixed-lists.js";
import { optionLists } from "./option-lists.js";
import { type Forms, type Noun, terms } from "./terms.js";

const { application, stage, record, link, role, mention, field, contact, organization } = terms;

const upcoming = "Upcoming";
const pinned = "Pinned";

const toward = (direction: InteractionDirection) => (direction === "incoming" ? "from" : "to");

function interactionWords(kind: InteractionKind, way: string, names: readonly string[]): string {
  const kindName = optionLists.fixed.interactionKinds[kind];
  if (names.length === 0) return kindName;
  const shown = names.length > 2 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  return `${kindName} ${way} ${list(shown, "and")}`;
}

const interactionName = (kind: InteractionKind, direction: InteractionDirection, names: readonly string[]) => interactionWords(kind, kind === "message" ? toward(direction) : "with", names);

const followUpCount = (n: number) => (n === 1 ? capitalized(terms.followUp.sentence.one) : count(n, terms.followUp.sentence));

export const records = {
  fields: {
    name: common.name,
    email: common.email,
    phone: common.phone,
    notePlaceholder: "Add a note",
    links: "Links",
    urlPlaceholder: "https://…",
    emailPlaceholder: "name@example.com",
    phonePlaceholder: "+1 555 123 4567",
    amountPlaceholder: "Amount",
    clear: (label: string) => `Clear ${label}`,
    salaryPeriod: (label: string) => `${label} Period`,
    withNote: (when: string, note: string) => `${when}${common.separator}${note}`,
    timePlaceholder: "Add a time",
    openLink: (label: string) => `Open ${label}`,
    emailLink: (address: string) => `Send Email to ${address}`,
    callLink: (number: string) => `Call ${number}`,
    openLinkTooltip: "Open Link",
    emailLinkTooltip: "Send Email",
    callLinkTooltip: "Call",
    underAMinute: "Under a minute",
  },

  relation: {
    createError: (typed: string) => `Couldn’t add ${quote(typed)}.`,
    open: (name: string) => `Open ${name}`,
    remove: (name: string) => `Remove ${name}`,
    add: (target: Noun) => `Add ${target.title.one}`,
    addLink: "Add Link",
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
    deletedToo: (one: boolean, going: readonly string[]) => `${one ? "Its" : "Their"} ${list(going, "and")} will be deleted too.`,
    removedFromOne: (n: number) => `It will also be removed from ${count(n, record.sentence)}.`,
    removedFromMany: `They will also be removed from the ${record.sentence.many} that link to them.`,
  },

  archiving: {
    archive: (type: Noun) => `${common.archive} ${type.title.one}`,
    restore: (type: Noun) => `${common.restore} ${type.title.one}`,
    archiveError: (name: string) => `Couldn’t archive ${quote(name)}.`,
    restoreError: (name: string) => `Couldn’t restore ${quote(name)}.`,
  },

  archived: {
    mark: "Archived",
    banner: (when: string) => `Archived ${when}.`,
    hidden: `Hidden from lists and the ${terms.dashboard.title}.`,
    on: (when: string) => `Archived ${when}`,
  },

  archive: {
    title: common.archive,
    sectionsLabel: `${common.archive} Sections`,
    restoreRow: (name: string) => `${common.restore} ${quote(name)}`,
    none: (things: Noun) => `No Archived ${things.title.many}`,
    noneBody: (things: Noun) => `Archive ${things.sentence.many} from their page or by selecting rows in a list.`,
  },

  applications: {
    showAll: (n: number) => `Show All (${n})`,
  },

  interactions: {
    occurredAt: common.date,
    kind: terms.fieldType.title.one,
    direction: "Direction",
    linkRequired: `Link at least one ${list(
      [contact, application, organization].map((noun) => noun.sentence.one),
      "or",
    )}.`,
    name: interactionName,
    upcoming,
    past: "Past",
    logError: `Couldn’t log the ${terms.interaction.sentence.one}.`,
    sinceLastContact: (days: string) => `${days} since ${terms.lastContact.sentence}`,
    logButtons: `Log ${terms.interaction.title.one}`,
    logShown: { message: "Messaged", call: "Called", meeting: "Met" } satisfies Record<InteractionKind, string>,
    you: "You",
    directionLine: (from: string, to: string) => `${from} to ${to}`,
    swapDirection: "Swap Direction",
    followUpRow: {
      label: "Follow Up",
      ahead: { 1: "Tomorrow", 3: "3 Days", 7: "1 Week" },
      choose: "Choose",
      goesOn: (names: readonly string[], day: string) => `Sets a ${terms.followUp.sentence.one} on ${list(names.map(quote), "and")} for ${day}.`,
    },
  },

  notes: {
    title: "Title",
    body: "Text",
    bodyPlaceholder: "Write something",
    edited: (when: string) => `Edited ${when}`,
    created: (when: string) => `Created ${when}`,
    reminder: terms.reminder.title.one,
    date: common.date,
    time: "Time",
    repeat: "Repeat",
    days: "Days",
    ends: "Ends",
    endsNever: "Never",
    every: "Every",
    starts: "Starts",
    endings: { never: "Never", on: "On Date", after: "After" },
    endDay: "End Date",
    step: { fewer: (unit: Forms) => `Fewer ${capitalized(unit.many)}`, more: (unit: Forms) => `More ${capitalized(unit.many)}` },
    times: { one: "time", many: "times" } satisfies Forms,
    timesLabel: "Times",
    state: "State",
    pinned,
    color: terms.color.title.one,
    coloring: {
      error: `Couldn’t change the ${terms.note.sentence.one}’s ${terms.color.sentence.one}.`,
    },
    show: "Show",
    segments: { all: "All", notes: terms.note.title.many, reminders: terms.reminder.title.many },
    empty: {
      all: { title: `No ${terms.note.title.many}`, description: `${terms.note.title.many} you write show here.` },
      notes: { title: `No ${terms.note.title.many} Without a Date`, description: `${terms.note.title.many} with no date show here.` },
      reminders: { title: `No ${terms.reminder.title.many}`, description: `${terms.note.title.many} with a date show here.` },
      noneOpen: `No open ${terms.reminder.sentence.many}.`,
    },
    rule: {
      everyDay: "Every day",
      everyWeekday: "Every weekday",
      every: (n: number, unit: Forms) => (n === 1 ? `Every ${unit.one}` : `Every ${n} ${unit.many}`),
      on: (rule: string, days: readonly string[]) => `${rule} on ${list(days, "and")}`,
      onThe: (rule: string, date: string) => `${rule} on the ${date}`,
      pick: "Choose how often it repeats.",
      until: (rule: string, day: string) => `${rule}, until ${day}`,
      dayList: (days: readonly string[]) => days.join(", "),
      units: { daily: dayForms, weekly: { one: "week", many: "weeks" }, monthly: { one: "month", many: "months" } } satisfies Record<Exclude<Repeat, "never">, Forms>,
    },
    doneMark: optionLists.fixed.reminderStates.done,
    groups: { pinned, others: "Others", overdue: "Overdue", today: "Today", upcoming, done: optionLists.fixed.reminderStates.done },
    markDone: {
      button: "Done",
      tooltip: "Mark as Done",
      label: (title: string) => `Mark ${title} as Done`,
      error: `Couldn’t mark the ${terms.reminder.sentence.one} as done.`,
      done: (title: string) => `${terms.reminder.title.one} ${quote(title)} marked done`,
    },
    markNotDone: {
      label: "Mark as Not Done",
      error: `Couldn’t mark the ${terms.reminder.sentence.one} as not done.`,
      done: (title: string) => `${terms.reminder.title.one} ${quote(title)} marked not done`,
    },
    pin: {
      pin: "Pin",
      unpin: "Unpin",
      pinned,
      error: `Couldn’t pin the ${terms.note.sentence.one}.`,
      unpinError: `Couldn’t unpin the ${terms.note.sentence.one}.`,
      done: (title: string) => `${terms.note.title.one} ${quote(title)} pinned`,
      undone: (title: string) => `${terms.note.title.one} ${quote(title)} unpinned`,
    },
    exportMarkdown: "Export .md",
    exportError: `Couldn’t export the ${terms.note.sentence.one}.`,
    importMarkdown: "Import .md",
    imported: (n: number) => `${count(n, terms.note.title)} imported`,
    importedSome: (n: number) => `${n} imported.`,
    importError: (files: readonly string[]) => `Couldn’t import ${files.length === 1 ? quote(files[0] ?? "") : `${files.length} files`}.`,
    untitled: terms.note.title.one,
    more: (title: string) => `${common.moreActions} for ${title}`,
  },

  tasks: {
    title: "Title",
    day: "Due",
    state: "Status",
    add: `Add ${terms.task.title.one}`,
    markDone: (title: string) => `${terms.task.title.one} ${quote(title)} marked done`,
    markOpen: (title: string) => `${terms.task.title.one} ${quote(title)} reopened`,
    markedDone: (n: number) => `${count(n, terms.task.title)} marked done`,
    markedOpen: (n: number) => `${count(n, terms.task.title)} marked open`,
    reopen: "Mark as Open",
    tick: {
      doneError: `Couldn’t mark the ${terms.task.sentence.one} as done.`,
      openError: `Couldn’t mark the ${terms.task.sentence.one} as open.`,
    },
  },

  blocks: {
    name: common.name,
    start: "Start",
    end: "End",
    time: "Time",
    repeat: "Repeat",
    color: terms.color.title.one,
    series: "Series",
    seriesDay: "Series Day",
    skipped: "Skipped",
    routine: terms.routine.title,
    remind: "Remind",
    notesCleared: `${terms.notes.title} Cleared`,
    days: "Days",
    moveError: (name: string) => `Couldn’t move ${quote(name)}.`,
    timeError: (name: string) => `Couldn’t change the time of ${quote(name)}.`,
    repeatError: (name: string) => `Couldn’t change the repeat of ${quote(name)}.`,
    remindError: (name: string) => `Couldn’t change Remind of ${quote(name)}.`,
  },

  waiting: {
    none: "Nothing Needed",
  },
  followUps: {
    cleared: (n: number) => `${followUpCount(n)} cleared`,
    kept: (n: number) => `${followUpCount(n)} kept`,
    keep: (n: number) => `Keep ${plural(n, terms.followUp.title)}`,
    add: `Add ${terms.followUp.title.one}`,
    keepError: (n: number) => `Couldn’t keep the ${plural(n, terms.followUp.sentence)}.`,
  },
  applied: {
    none: `Not ${terms.applied.title} Yet`,
    loadError: common.loadError("Date"),
    afterError: (label: string, stageName: string) => `${label} must be after ${quote(stageName)}.`,
    beforeError: (label: string, stageName: string) => `${label} must be before ${quote(stageName)}.`,
  },

  stageHistory: {
    add: "Add Entry",
    addTooltip: "Add Entry",
    addTitle: "New Entry",
    editTitle: "Edit Entry",
    description: `Which ${stage.sentence.one} the ${application.sentence.one} entered, and when.`,
    soFar: (length: string) => `${length} so far`,
    editEntry: (stageName: string, day: string, length: string) => `Edit ${stageName}, ${day}, ${length}`,
    stagePlaceholder: "Choose",
    date: common.date,
    adding: "Adding…",
    addError: "Couldn’t add the entry.",
    deleteError: "Couldn’t delete the entry.",
    onlyEntry: "The only entry can’t be deleted.",
    futureError: (label: string) => `${label} can’t be in the future.`,
    notObjectError: "An entry must be a set of named values.",
  },

  links: {
    add: (names: Noun) => `Add ${names.title.one}`,
    edit: (oneLine: string) => `Edit ${oneLine}`,
    linkError: (name: string) => `Couldn’t add ${quote(name)}.`,
    removeError: (name: string) => `Couldn’t remove ${quote(name)}.`,
    roleLabel: (list: Noun, side: Noun) => (list.title.one === role.title.one ? `${side.title.one} ${role.title.one}` : list.title.one),
    roleOptionError: (what: Noun) => `${what.title.one} must be one of its options.`,
    sideBothError: (label: string) => `${label} can’t be existing and new.`,
    sideExistingError: (label: string) => `${label} must already exist.`,
    notObjectError: `${article(link.sentence.one, { start: true })} ${link.sentence.one} must be a set of named values.`,
    organizationDescription: `The ${contact.sentence.one}’s ${role.sentence.one} at this ${organization.sentence.one}.`,
    applicationDescription: `The ${contact.sentence.one}’s ${role.sentence.one} in this ${application.sentence.one}.`,
  },

  mentions: {
    title: "Mentioned In",
    loadError: common.loadError(mention.title.many),
  },
} as const;
