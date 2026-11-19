import { article, count, list } from "./format.js";
import { type Noun, terms } from "./terms.js";

export const common = {
  cancel: "Cancel",
  save: "Save",
  delete: "Delete",
  edit: "Edit",
  add: "Add",
  remove: "Remove",
  open: "Open",
  close: "Close",
  back: "Back",
  retry: "Retry",
  undo: "Undo",
  search: "Search",
  moreActions: "More actions",
  none: "None",
  noMatches: "No matches",
  loading: "Loading…",
  loadingLabel: "Loading",

  unexpectedError: "Something went wrong. Try again.",
  offlineError: "You're offline. Check your connection and try again.",
  unreachableError: "Couldn't reach the server. Check your connection and try again.",
  timedOutError: "The server took too long to answer. Try again.",
  serverDownError: "The server isn't answering right now. Try again in a moment.",
  saveError: "Couldn't save.",
  notFoundError: "Not found.",
  // `what` is a name in its sentence form: "Couldn't load stages".
  loadError: (what: string) => `Couldn't load ${what}`,
  // `label` is the field's label as shown: "Name is required."
  requiredError: (label: string) => `${label} is required.`,
  // What holds an option, for its delete: records that have it in a field, links that have it as their role. Records
  // are named even at 0 when nothing else is.
  optionUsers: ({ records, links }: { records: number; links: number }) =>
    list([...(records > 0 || links === 0 ? [count(records, terms.record.sentence)] : []), ...(links > 0 ? [count(links, terms.link.sentence)] : [])], "and"),
  nameTakenError: (thing: Noun) => `${article(thing.sentence.one, { start: true })} ${thing.sentence.one} with this name exists.`,

  // The text of the shared components (dialogs, pickers, tables, the page frame).
  components: {
    discardChanges: {
      title: "Discard unsaved changes?",
      confirmBody: "Your edits haven't been saved.",
      confirmButton: "Discard",
      cancelButton: "Keep editing",
    },
    inlineField: { changedError: "Not saved: this changed since you typed it." },
    sortDirection: { ascending: "Ascending", descending: "Descending" },
    selectAll: "Select all",
    selectRow: (name: string) => `Select ${name}`,
    overflowList: { hidden: (joined: string) => `and ${joined}` },
    pageStatus: { saving: "Saving…", refreshError: "Couldn't refresh", offline: "Offline" },
    record: { noFields: "No fields yet." },
    relationPicker: {
      searchOrCreate: (thing: string) => `Search or create ${thing}`,
      searchError: "Couldn't search.",
      searching: "Searching…",
      create: (thing: string, typed: string) => `Create ${thing} “${typed}”`,
    },
    rowDelete: { label: (name: string) => `Delete ${name}` },
    sortable: {
      position: (place: number, total: number) => `position ${place} of ${total}`,
      pickedUp: (name: string, place: string) => `Picked up ${name}, ${place}.`,
      moved: (name: string, place: string) => `${name} moved to ${place}.`,
      droppedAt: (name: string, place: string) => `${name} dropped at ${place}.`,
      dropped: (name: string) => `${name} dropped.`,
      cancelled: (name: string, place: string) => `Move cancelled. ${name} is back at ${place}.`,
      move: (name: string) => `Move ${name}`,
    },
    picker: { showMore: "Show more" },
    richText: {
      bold: "Bold",
      italic: "Italic",
      strikethrough: "Strikethrough",
      bulletList: "Bullet list",
      numberedList: "Numbered list",
      quote: "Quote",
      toolbar: "Formatting",
    },
    breadcrumb: { more: "More" },
    commandDialog: { title: "Command Palette", description: "Search for a command to run..." },
    sidebar: { title: "Sidebar", description: "Displays the mobile sidebar.", toggle: "Toggle Sidebar" },
  },
} as const;
