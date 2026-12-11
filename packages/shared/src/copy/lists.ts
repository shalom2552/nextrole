import { common } from "./common.js";
import { records } from "./records.js";
import { article, count, list, plural, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { field, column, view, record, option } = terms;

type Hiding = "search" | "filters" | "both";
const hiding = { both: "search and filters", filters: "filters", search: "search" } as const;
const clearSearch = "Clear Search";
const hidden = (n: number) => `${count(n, column.sentence)} hidden`;
const clearHiding = { both: "Clear Search and Filters", filters: "Clear Filters", search: clearSearch } as const;
const { days } = common;
const agoUnit = (n: number) => `${plural(n, days)} ago`;
const fromNowUnit = (n: number) => `${plural(n, days)} from now`;

export const lists = {
  searchFields: `Search ${field.title.many}`,

  toolbar: {
    new: "New",
  },

  search: {
    label: common.search,
    placeholder: common.search,
    clear: clearSearch,
  },

  empty: {
    noMatches: common.noMatchesTitle,
    noMatchesBody: (type: Noun, what: Hiding) => `No ${type.sentence.many} match the ${hiding[what]}.`,
    clear: (what: Hiding) => clearHiding[what],
    none: (plural: string) => `No ${plural}`,
    noneBody: (plural: string) => `${plural} you add show here.`,
  },

  display: {
    title: "Display",
    tooltip: "Display",
    name: (changed: readonly string[]) => ["Display", ...changed].join(", "),
    sort: "Sort",
    group: "Group",
    sortBy: "Sort By",
    groupBy: "Group By",
    sortedBy: (label: string) => `Sort by ${label}`,
    groupedBy: (label: string) => `Group by ${label}`,
    sortChanged: (label: string, descending: boolean) => `sorted by ${label}${descending ? " descending" : ""}`,
    groupChanged: (label: string) => `grouped by ${label}`,
    kanbanChanged: `kanban ${view.sentence.one}`,
    noGrouping: "No Grouping",
    showArchived: "Show Archived",
    showArchivedChanged: "archived shown",
    showingArchived: (n: number) => `Showing Archived${common.separator}${n}`,
    hideArchived: "Hide Archived",
  },

  columns: {
    title: column.title.many,
    reset: `Reset ${column.title.many}`,
    shown: (shown: number, all: number) => `${shown} of ${all} ${column.sentence.many} shown`,
  },

  filter: {
    title: "Filter",
    filters: "Filters",
    filterBy: "Filter By",
    active: (title: string, n: number) => `${title}, ${n} active`,
    remove: "Remove Filter",
    removeChip: (label: string) => `Remove ${label} Filter`,
    chip: (label: string, condition: string | null) => (condition ? `${label}: ${condition}` : label),
    noFields: `No ${field.sentence.many} to filter by`,
    searchOptions: (label: string) => `Search ${label}`,
    noOptions: `No ${option.sentence.many}`,
    chosen: (n: number) => `${n} chosen`,
    is: "Is",
    isNot: "Is Not",
    picked: (names: readonly string[], { not = false, empty = false } = {}) => {
      const picks = [...names, ...(empty ? ["empty"] : [])];
      return not ? picks.map((pick) => `not ${pick}`).join(", ") : list(picks, "or");
    },
    checked: "Checked",
    notChecked: "Not Checked",
    checkedCondition: "checked",
    notCheckedCondition: "not checked",
    condition: "Condition",
    from: "From",
    to: "To",
    number: "Number",
    ops: { on: "On", before: "Before", after: "After", between: "Between", lt: "Under", gt: "Over", eq: "Equals" },
    ...common.near,
    daysAgo: (n: number) => `${n} ${agoUnit(n)}`,
    daysFromNow: (n: number) => `${n} ${fromNowUnit(n)}`,
    pastDays: (n: number) => `past ${count(n, days)}`,
    nextDays: (n: number) => `next ${count(n, days)}`,
    dayKinds: { date: common.date, ago: "Ago", fromNow: "From Now" },
    dayType: "Day Type",
    dayKind: (end: string) => `${end} Type`,
    agoUnit,
    fromNowUnit,
    zeroIsToday: "0 is today.",
    daysError: (max: number) => `Days must be a whole number up to ${max.toLocaleString("en-US")}.`,
    shortcuts: "Shortcuts",
    shortcut: { today: "Today", past: (n: number) => `Past ${n} Days`, next: (n: number) => `Next ${n} Days` },
    before: (day: string) => `before ${day}`,
    after: (day: string) => `after ${day}`,
    onOrBefore: (day: string) => `on or before ${day}`,
    onOrAfter: (day: string) => `on or after ${day}`,
    under: (n: string) => `under ${n}`,
    over: (n: string) => `over ${n}`,
    atMost: (n: string) => `at most ${n}`,
    atLeast: (n: string) => `at least ${n}`,
    range: (low: string, high: string) => `${low} to ${high}`,
    salaryHint: "Compared per year, so a monthly salary counts 12 times.",
  },

  views: {
    all: "All",
    allOf: (types: string) => `All ${types}`,
    todo: "To Do",
    tabs: view.title.many,
    new: `New ${view.title.one}`,
    options: `${view.title.one} Options`,
    opensOptions: `Opens ${view.sentence.one} options`,
    unsaved: "Unsaved changes",
    name: common.name,
    defaultName: (n: number) => `${view.title.one} ${n}`,
    duplicate: `Duplicate ${view.title.one}`,
    delete: `Delete ${view.title.one}`,
    saveAs: `Save as ${view.title.one}`,
    save: common.save,
    saveChanges: "Save Changes",
    reset: common.reset,
    resetChanges: "Reset Changes",
    loadError: common.loadError(view.title.many),
    renameError: `Couldn’t rename the ${view.sentence.one}.`,
    saveError: `Couldn’t save the ${view.sentence.one}.`,
    saveNamedError: (name: string) => `Couldn’t save ${quote(name)}.`,
    deleteError: `Couldn’t delete the ${view.sentence.one}.`,
    gone: `This ${view.sentence.one} doesn’t exist. ${common.reload}`,
    mustBeObject: `${article(view.sentence.one, { start: true })} ${view.sentence.one} must be a set of named values.`,
    unknownSetting: (name: string) => `Unknown ${view.sentence.one} setting ${quote(name)}.`,
    builtInKept: (how: "renamed" | "deleted") => `${article(terms.builtIn.sentence, { start: true })} ${terms.builtIn.sentence} ${view.sentence.one} can’t be ${how}.`,
  },

  viewType: {
    label: `${view.title.one} Type`,
    table: `Table ${view.title.one}`,
    kanban: `Kanban ${view.title.one}`,
  },

  board: {
    hidden,
    afterCount: (n: number) => `, ${hidden(n)}`,
    allHidden: (title: string) => `All ${title} Hidden`,
    allHiddenBody: "The cards are in hidden columns.",
    showAll: "Show All",
    hideEmpty: "Hide Empty",
    emptyNote: "Empty",
    hideEmptyChanged: "empty columns hidden",
    cardFields: `Card ${field.title.many}`,
    cardFieldsReset: `Reset Card ${field.title.many}`,
    cardFieldsChanged: (n: number) => `${count(n, field.sentence)} on cards`,
    cardJoin: common.separator,
    cardLabeled: (label: string, value: string) => `${label} ${value}`,
    columnActions: (column: string) => `${common.moreActions} for ${column}`,
    rename: "Rename",
    moveLeft: "Move Left",
    moveRight: "Move Right",
    hide: "Hide",
    editList: (title: string) => `Edit ${title}`,
    choiceChanged: (what: string, name: string, to: string) => `${what} of ${quote(name)} changed to ${to}`,
    choiceError: (name: string) => `Couldn’t change ${quote(name)}.`,
    deleteError: (name: string) => `Couldn’t delete ${quote(name)}.`,
  },

  kanban: {
    instructions: "To pick up a card, press Space. Press Left or Right to move it to another column, then Space to drop it, or Escape to cancel.",
    pickedUp: (name: string, column: string) => `Picked up ${name} from ${column}.`,
    over: (name: string, column: string) => `${name} is over ${column}.`,
    dropped: (name: string, column: string) => `${name} dropped in ${column}.`,
    cancelled: (name: string, column: string) => `Move canceled. ${name} is back in ${column}.`,
    moveError: (name: string) => `Couldn’t move ${quote(name)}.`,
    newIn: (type: Noun, column: string) => `New ${type.title.one} in ${column}`,
  },

  bulk: {
    selected: (amount: number | string) => `${amount} selected`,
    of: (n: number, total: number) => `${n} of ${total}`,
    selectAll: "Select All",
    clearSelection: "Clear Selection",
    moveToStage: `Move to ${terms.stage.title.one}`,
    setField: `Set ${field.title.one}`,
    delete: common.delete,
    archive: common.archive,
    restore: common.restore,
    markDone: "Mark as Done",
    markOpen: records.tasks.reopen,
    archiveError: (n: number, thing: Noun) => `Couldn’t archive ${count(n, thing.sentence)}.`,
    restoreError: (n: number, thing: Noun) => `Couldn’t restore ${count(n, thing.sentence)}.`,
    deleteTitleOne: (name: string) => `Delete ${quote(name)}?`,
    deleteTitleMany: (n: number, thing: Noun) => `Delete ${count(n, thing.title)}?`,
    deleteError: (n: number, thing: Noun) => `Couldn’t delete ${count(n, thing.sentence)}.`,
    changeError: (n: number, thing: Noun) => `Couldn’t change ${count(n, thing.sentence)}.`,
    idsError: `The selection must be ${record.sentence.one} IDs.`,
    limitError: (limit: number) => `Select 1 to ${limit} ${record.sentence.many}.`,
  },

  state: {
    updated: "Updated",
    relevance: "Relevance",
    searchLabel: common.search,
    keyLists: {
      columns: {
        notList: `${column.title.many} must be a list of ${field.sentence.many}, or empty.`,
        badEntry: `Each ${column.sentence.one} must be a ${field.sentence.one} ID.`,
        once: `Each ${column.sentence.one} can be shown only once.`,
        tooMany: (n: string) => `${article(view.sentence.one, { start: true })} ${view.sentence.one} can have at most ${n} ${column.sentence.many}.`,
      },
      hiddenColumns: {
        notList: `Hidden ${column.sentence.many} must be a list of ${column.sentence.many}.`,
        badEntry: `Each hidden ${column.sentence.one} must be a ${column.sentence.one} ID.`,
        once: `Each ${column.sentence.one} can be hidden only once.`,
        tooMany: (n: string) => `${article(view.sentence.one, { start: true })} ${view.sentence.one} can hide at most ${n} ${column.sentence.many}.`,
      },
      cardFields: {
        notList: `Card ${field.sentence.many} must be a list of ${field.sentence.many}, or empty.`,
        badEntry: `Each card ${field.sentence.one} must be a ${field.sentence.one} ID.`,
        once: `Each ${field.sentence.one} can be on a card only once.`,
        tooMany: (n: string) => `Cards can show at most ${n} ${field.sentence.many}.`,
      },
    },
    hideEmptyError: "Hide Empty must be on or off.",
    showArchivedError: "Show Archived must be on or off.",
    tooManyFilters: (n: string) => `${article(view.sentence.one, { start: true })} ${view.sentence.one} can have at most ${n} filters.`,
    searchError: "Search must be text.",
    filtersError: "Filters must be a list of filters.",
    filterError: `Each filter needs ${article(field.sentence.one)} ${field.sentence.one} and a value.`,
    filterOnce: `Each ${field.sentence.one} can have only one filter.`,
    sortError: `Sort must name ${article(field.sentence.one)} ${field.sentence.one}.`,
    sortDirectionError: (directions: readonly string[]) => `Sort direction must be ${list(directions.map(quote), "or")}.`,
    sortShapeError: `Sort can hold only ${article(field.sentence.one)} ${field.sentence.one} and a direction.`,
    groupError: `Group must name ${article(field.sentence.one)} ${field.sentence.one}, or be empty.`,
    viewTypeError: `Unknown ${view.sentence.one} type.`,
    mustBeObject: "Display settings must be a set of named values.",
    unknownSetting: (name: string) => `Unknown display setting ${quote(name)}.`,
    noValue: (label: string) => `No ${label}`,
  },
} as const;
