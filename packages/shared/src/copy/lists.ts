import { common } from "./common.js";
import { count, list, quote } from "./format.js";
import { type Noun, terms } from "./terms.js";

const { field, column, view, record, option } = terms;

const hiding = { both: "search and filters", filters: "filters", search: "search" } as const;
const clearHiding: Record<string, string> = {
  [hiding.both]: "Clear Search and Filters",
  [hiding.filters]: "Clear Filters",
  [hiding.search]: "Clear Search",
};

export const lists = {
  // The screen reader name of the search box in the Display panel, the Filter menu and the bulk Set Field menu. Its
  // placeholder is `common.search`.
  searchFields: `Search ${field.title.many}`,

  toolbar: {
    new: "New",
  },

  search: {
    label: common.search,
    placeholder: common.search,
    clear: "Clear Search",
  },

  empty: {
    noMatches: common.noMatchesTitle,
    // `what` is what hides the rows, as `hiding` words it.
    noMatchesBody: (plural: string, what: string) => `No ${plural} match the ${what}.`,
    // A button, so title form; Clear Search must equal `search.clear`, which the list tests find it by.
    clear: (what: string) => clearHiding[what] ?? `Clear ${what}`,
    hiding,
    // `plural` is the type in its title form: "No Applications".
    none: (plural: string) => `No ${plural}`,
    noneBody: (plural: string) => `${plural} you add show up here.`,
  },

  display: {
    title: "Display",
    tooltip: "Display",
    // The button's screen reader name, with what differs from the list's default: "Display, grouped by Location".
    name: (changed: readonly string[]) => ["Display", ...changed].join(", "),
    sort: "Sort",
    group: "Group",
    sortBy: "Sort By",
    groupBy: "Group By",
    sortedBy: (label: string) => `Sort by ${label}`,
    groupedBy: (label: string) => `Group by ${label}`,
    sortChanged: (label: string, descending: boolean) => `sorted by ${label}${descending ? " descending" : ""}`,
    groupChanged: (label: string) => `grouped by ${label}`,
    noGrouping: "No Grouping",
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
    // A chip's text: the field's label, then its condition once it has one ("Priority: High").
    chip: (label: string, condition: string | null) => (condition ? `${label}: ${condition}` : label),
    noFields: `No ${field.sentence.many} to filter by`,
    searchOptions: (label: string) => `Search ${label}`,
    noOptions: `No ${option.sentence.many}`,
    chosen: (n: number) => `${n} chosen`,
    checked: "Checked",
    notChecked: "Not Checked",
    checkedCondition: "checked",
    notCheckedCondition: "not checked",
    condition: "Condition",
    from: "From",
    to: "To",
    number: "Number",
    ops: { before: "Before", after: "After", between: "Between", lt: "Under", gt: "Over", eq: "Equals" },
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
    tabs: view.title.many,
    new: `New ${view.title.one}`,
    options: `${view.title.one} Options`,
    opensOptions: `Opens ${view.sentence.one} options`,
    unsaved: "Unsaved changes",
    name: common.name,
    defaultName: (n: number) => `${view.title.one} ${n}`,
    saveAsNew: `Save as New ${view.title.one}`,
    delete: `Delete ${view.title.one}`,
    saveAs: `Save as ${view.title.one}`,
    save: common.save,
    saveChanges: "Save Changes",
    reset: "Reset",
    resetChanges: "Reset Changes",
    loadError: common.loadError(view.title.many),
    renameError: `Couldn’t rename the ${view.sentence.one}.`,
    saveError: `Couldn’t save the ${view.sentence.one}.`,
    saveNamedError: (name: string) => `Couldn’t save ${quote(name)}.`,
    deleteError: `Couldn’t delete the ${view.sentence.one}.`,
    gone: `This ${view.sentence.one} doesn’t exist. Reload the page.`,
    mustBeObject: `A ${view.sentence.one} must be a set of named values.`,
    unknownSetting: (name: string) => `Unknown ${view.sentence.one} setting ${quote(name)}.`,
  },

  bulk: {
    selected: (n: number) => `${n} selected`,
    selectAll: "Select All",
    clearSelection: "Clear Selection",
    atMost: (limit: number) => `${limit} at most`,
    moveToStage: `Move to ${terms.stage.title.one}`,
    setField: `Set ${field.title.one}`,
    delete: common.delete,
    deleteTitleOne: (name: string) => `Delete ${quote(name)}?`,
    deleteTitleMany: (n: number, thing: Noun) => `Delete ${count(n, thing.title)}?`,
    deleteError: (n: number, thing: Noun) => `Couldn’t delete ${count(n, thing.sentence)}.`,
    changeError: (n: number, thing: Noun) => `Couldn’t change ${count(n, thing.sentence)}.`,
    idsError: `The selection must be a list of ${record.sentence.one} IDs.`,
    limitError: (limit: number) => `Select 1 to ${limit} ${record.sentence.many}.`,
  },

  state: {
    updated: "Updated",
    searchLabel: common.search,
    tooManyColumns: (n: string) => `A ${view.sentence.one} can have at most ${n} ${column.sentence.many}.`,
    tooManyFilters: (n: string) => `A ${view.sentence.one} can have at most ${n} filters.`,
    columnsError: `${column.title.many} must be a list of ${field.sentence.many}, or empty.`,
    columnOnce: `Each ${column.sentence.one} can be shown only once.`,
    searchError: "Search must be text.",
    filtersError: "Filters must be a list of filters.",
    filterError: `Each filter must name a ${field.sentence.one} and hold a complete value.`,
    filterOnce: `Each ${field.sentence.one} can have only one filter.`,
    sortError: `Sort must name a ${field.sentence.one}.`,
    // `directions` are the values a request may send: “asc” or “desc”.
    sortDirectionError: (directions: readonly string[]) => `Sort direction must be ${list(directions.map(quote), "or")}.`,
    sortShapeError: `Sort can hold only a ${field.sentence.one} and a direction.`,
    groupError: `Group must name a ${field.sentence.one}, or be empty.`,
    viewTypeError: `${view.title.one} type must be one of the known types.`,
    mustBeObject: "Display settings must be a set of named values.",
    unknownSetting: (name: string) => `Unknown display setting ${quote(name)}.`,
    noValue: (label: string) => `No ${label}`,
  },
} as const;
