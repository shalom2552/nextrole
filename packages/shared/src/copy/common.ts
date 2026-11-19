import { article, count, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const checkConnection = "Check your connection and try again.";
const offline = "You’re offline.";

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
  // The tooltip of every clear button; its screen reader name says what it clears.
  clear: "Clear",
  moreActions: "More Actions",
  none: "None",
  // Words several areas label a field, setting or column with.
  name: "Name",
  email: "Email",
  phone: "Phone",
  date: "Date",
  // Inline, in a picker or menu. `noMatchesTitle` is an empty state's title.
  noMatches: "No results",
  noMatchesTitle: "No Results",
  loading: "Loading…",
  loadingLabel: "Loading",

  unexpectedError: "Something went wrong. Try again.",
  // Follows a failed action's "Couldn’t …" line when nothing says why.
  tryAgain: "Try again.",
  offlineError: `${offline} ${checkConnection}`,
  unreachableError: `Couldn’t reach the server. ${checkConnection}`,
  // Follows a failed action's "Couldn’t …" line in place of `unreachableError`, which with it is too long for a toast.
  checkConnection,
  // Follows a failed action's "Couldn’t …" line in place of `offlineError`, for the same reason.
  offlineReason: offline,
  timedOutError: "The server took too long to respond. Try again.",
  serverDownError: "The server isn’t responding. Try again in a moment.",
  saveError: "Couldn’t save.",
  notFoundError: "Not found.",
  // `what` is a name in its title form: "Couldn’t Load Stages".
  loadError: (what: string) => `Couldn’t Load ${what}`,
  // `label` is the field's label as shown: "Name is required."
  requiredError: (label: string) => `${label} is required.`,
  // What holds an option, for its delete: records that have it in a field, links that have it as their role. Records
  // are named even at 0 when nothing else is.
  optionUsers: ({ records, links }: { records: number; links: number }) =>
    list([...(records > 0 || links === 0 ? [count(records, terms.record.sentence)] : []), ...(links > 0 ? [count(links, terms.link.sentence)] : [])], "and"),
  nameTakenError: (thing: Noun) => `${article(thing.sentence.one, { start: true })} ${thing.sentence.one} with this name already exists.`,

  // The text of the shared components (dialogs, pickers, tables, the page frame).
  components: {
    discardChanges: {
      title: "Discard Unsaved Changes?",
      confirmButton: "Discard",
      cancelButton: "Keep Editing",
    },
    inlineField: { changedError: "Not saved. This was changed elsewhere while you typed." },
    sortDirection: { ascending: "Ascending", descending: "Descending" },
    selectAll: "Select All",
    selectRow: (name: string) => `Select ${name}`,
    overflowList: { hidden: (joined: string) => `and ${joined}` },
    pageStatus: { saving: "Saving…", refreshError: "Couldn’t refresh", offline: "Offline" },
    record: { noFields: `No ${terms.field.sentence.many}` },
    relationPicker: {
      searchOrCreate: "Search or add",
      searchError: "Couldn’t search.",
      searching: "Searching…",
      // `thing` is the type in its title form: New Contact “Amit Levi”.
      create: (thing: string, typed: string) => `New ${thing} ${quote(typed)}`,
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
      // The drag handle's tooltip.
      moveTooltip: "Drag to Reorder",
    },
    picker: { showMore: "Show More" },
    richText: {
      bold: "Bold",
      italic: "Italic",
      strikethrough: "Strikethrough",
      bulletList: "Bullet List",
      numberedList: "Numbered List",
      quote: "Quote",
      toolbar: "Formatting",
    },
    breadcrumb: { label: "Breadcrumb", more: "More" },
    commandDialog: { title: "Commands", description: "Search for a command to run." },
    sidebar: { title: "Sidebar", description: "Go to any page of the app." },
  },
} as const;
