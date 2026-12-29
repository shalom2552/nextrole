import { article, capitalized, count, dayForms, list, plural, quote } from "./format.js";
import type { OptionUsers } from "../option-lists/parse.js";
import { type Noun, terms } from "./terms.js";

export type OptionUserCounts = Pick<OptionUsers, "records" | "links"> & Partial<Pick<OptionUsers, "history" | "profile">>;

export const optionHolders = ({ records, links, profile = false }: OptionUserCounts) => records + links + (profile ? 1 : 0);

export const optionUsersParts = ({ records, links, profile = false }: OptionUserCounts, form: "sentence" | "title") => [
  ...(records > 0 || (links === 0 && !profile) ? [count(records, terms.record[form])] : []),
  ...(links > 0 ? [count(links, terms.link[form])] : []),
  ...(profile ? [form === "sentence" ? `your ${terms.profile.sentence}` : terms.profile.title] : []),
];

const optionUsers = (users: OptionUserCounts) => list(optionUsersParts(users, "sentence"), "and");

const checkConnection = "Check your connection.";
const tryAgain = "Try again.";
const wentWrong = "Something went wrong.";
const tookTooLong = "The server took too long.";
const serverDown = "The server isn’t responding.";

const leadForms = { minutes: { one: "minute", many: "minutes" }, hours: { one: "hour", many: "hours" }, days: dayForms };

const newNamed = (thing: string, typed: string) => `New ${thing} ${quote(typed)}`;
const offline = "You’re offline.";

export const common = {
  cancel: "Cancel",
  save: "Save",
  delete: "Delete",
  archive: "Archive",
  restore: "Restore",
  edit: "Edit",
  add: "Add",
  remove: "Remove",
  open: "Open",
  close: "Close",
  back: "Back",
  retry: "Retry",
  undo: "Undo",
  redo: "Redo",
  goTo: (label: string) => `Go to ${label}`,
  sectionOf: (parent: string, section: string) => `${parent}, ${section}`,
  newNamed,
  search: "Search",
  clear: "Clear",
  reset: "Reset",
  moreActions: "More Actions",
  none: "None",
  name: "Name",
  email: "Email",
  phone: "Phone",
  date: "Date",
  separator: " · ",
  listSeparator: ", ",
  days: dayForms,
  lead: {
    off: "Off",
    offHint: "Sends no notification.",
    atStart: "At Start",
    beforeStart: "Before",
    unit: "Unit",
    units: { minutes: "Minutes", hours: "Hours", days: "Days" },
    atStartHint: "Notifies you when it starts.",
    count: "Time Before",
    unitOf: (n: number, unit: keyof typeof leadForms) => capitalized(plural(n, leadForms[unit])),
    unitBefore: (n: number, unit: keyof typeof leadForms) => `${plural(n, leadForms[unit])} before`,
    before: (n: number, unit: keyof typeof leadForms) => `${count(n, leadForms[unit])} before`,
    fewer: (unit: keyof typeof leadForms) => `Fewer ${capitalized(leadForms[unit].many)}`,
    more: (unit: keyof typeof leadForms) => `More ${capitalized(leadForms[unit].many)}`,
    named: (label: string, lead: string) => `${label}, ${lead}`,
  },
  when: { today: "Today", yesterday: "Yesterday", tomorrow: "Tomorrow" },
  near: { today: "today", yesterday: "yesterday", tomorrow: "tomorrow" },
  noMatches: "No results",
  noMatchesTitle: "No Results",
  loading: "Loading…",
  loadingLabel: "Loading",

  unexpectedError: `${wentWrong} ${tryAgain}`,
  tryAgain,
  reload: "Reload.",
  offlineError: `${offline} ${checkConnection}`,
  unreachableError: `Couldn’t reach the server. ${checkConnection}`,
  timedOutError: `${tookTooLong} ${tryAgain}`,
  serverDownError: `${serverDown} ${tryAgain}`,
  shortReason: { checkConnection, offline, wentWrong, tookTooLong, serverDown },
  saveError: "Couldn’t save.",
  notFoundError: "Not found.",
  loadError: (what: string) => `Couldn’t Load ${what}`,
  requiredError: (label: string) => `${label} is required.`,
  optionUsersUse: (users: OptionUserCounts) => `${capitalized(optionUsers(users))} ${plural(optionHolders(users), { one: "uses", many: "use" })}`,
  nameTakenError: (thing: Noun) => `${article(thing.sentence.one, { start: true })} ${thing.sentence.one} with this name already exists.`,

  components: {
    discardChanges: {
      title: "Discard Unsaved Changes?",
      confirmButton: "Discard",
      cancelButton: "Keep Editing",
    },
    inlineField: { changedError: "Not saved. This was changed elsewhere while you typed." },
    sortDirection: { ascending: "Ascending", descending: "Descending" },
    selectRow: (name: string) => `Select ${name}`,
    overflowList: { hidden: (joined: string) => `and ${joined}` },
    pageStatus: { saving: "Saving…", refreshError: "Couldn’t refresh", offline: "Offline" },
    record: {
      empty: (things: Noun) => `No ${things.title.many}`,
      showPanel: "Show Details",
      hidePanel: "Hide Details",
    },
    relationPicker: {
      searchOrCreate: "Search or add",
      searchError: "Couldn’t Search",
      searching: "Searching…",
      create: newNamed,
    },
    rowDelete: { label: (name: string) => `Delete ${name}` },
    sortable: {
      position: (place: number, total: number) => `position ${place} of ${total}`,
      pickedUp: (name: string, place: string) => `Picked up ${name}, ${place}.`,
      moved: (name: string, place: string) => `${name} moved to ${place}.`,
      droppedAt: (name: string, place: string) => `${name} dropped at ${place}.`,
      dropped: (name: string) => `${name} dropped.`,
      cancelled: (name: string, place: string) => `Move canceled. ${name} is back at ${place}.`,
      move: (name: string) => `Move ${name}`,
      moveTooltip: "Drag to Reorder",
    },
    picker: { showMore: "Show More" },
    fileDrop: {
      kinds: { json: "JSON file" },
      dropPrompt: (many: boolean) => (many ? "Drop files here or" : "Drop a file here or"),
      choose: (many: boolean) => (many ? "Choose Files" : "Choose File"),
      chooseInline: (many: boolean) => (many ? "choose files" : "choose one"),
      dropNow: (many: boolean) => (many ? "Drop the files to add them" : "Drop the file to add it"),
      limit: (kind: string, megabytes: number) => `${capitalized(kind)}, up to ${megabytes} MB.`,
      chosen: (many: boolean) => (many ? "Chosen Files" : "Chosen File"),
      remove: (name: string) => `Remove ${quote(name)}`,
      wrongKindError: (name: string, kind: string) => `${quote(name)} isn’t ${article(kind)} ${kind}.`,
      tooLargeError: (name: string, megabytes: number) => `${quote(name)} is over ${megabytes} MB.`,
      folderError: (name: string) => `${quote(name)} is a folder. Choose a file.`,
      oneFileError: "Drop one file at a time.",
    },
    fold: { more: "Show More", less: "Show Less" },
    richText: {
      bold: "Bold",
      italic: "Italic",
      strikethrough: "Strikethrough",
      bulletList: "Bullet List",
      numberedList: "Numbered List",
      checklist: "Checklist",
      quote: "Quote",
      heading: "Heading",
      divider: "Divider",
      toolbar: "Formatting",
    },
    breadcrumb: { label: "Breadcrumb", more: "More" },
    commandDialog: { title: "Commands", description: "Search for a command to run." },
    sidebar: { title: "Sidebar", description: "Go to any page of the app." },
  },
} as const;
