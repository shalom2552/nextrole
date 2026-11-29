import { article, capitalized, count, list, plural, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

interface OptionHolders {
  records: number;
  links: number;
  profile?: boolean;
}

export const optionHolders = ({ records, links, profile = false }: OptionHolders) => records + links + (profile ? 1 : 0);

const optionUsers = ({ records, links, profile = false }: OptionHolders) =>
  list(
    [
      ...(records > 0 || (links === 0 && !profile) ? [count(records, terms.record.sentence)] : []),
      ...(links > 0 ? [count(links, terms.link.sentence)] : []),
      ...(profile ? [`your ${terms.profile.sentence}`] : []),
    ],
    "and",
  );

const checkConnection = "Check your connection.";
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
  clear: "Clear",
  reset: "Reset",
  moreActions: "More Actions",
  none: "None",
  name: "Name",
  email: "Email",
  phone: "Phone",
  date: "Date",
  separator: " · ",
  days: { one: "day", many: "days" },
  noMatches: "No results",
  noMatchesTitle: "No Results",
  loading: "Loading…",
  loadingLabel: "Loading",

  unexpectedError: "Something went wrong. Try again.",
  tryAgain: "Try again.",
  reload: "Reload.",
  offlineError: `${offline} ${checkConnection}`,
  unreachableError: `Couldn’t reach the server. ${checkConnection}`,
  checkConnection,
  offlineReason: offline,
  timedOutError: "The server took too long. Try again.",
  serverDownError: "The server isn’t responding. Try again.",
  saveError: "Couldn’t save.",
  notFoundError: "Not found.",
  loadError: (what: string) => `Couldn’t Load ${what}`,
  requiredError: (label: string) => `${label} is required.`,
  optionUsers,
  optionUsersUse: (users: OptionHolders) => `${capitalized(optionUsers(users))} ${plural(optionHolders(users), { one: "uses", many: "use" })}`,
  nameTakenError: (thing: Noun) => `${article(thing.sentence.one, { start: true })} ${thing.sentence.one} with this name already exists.`,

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
