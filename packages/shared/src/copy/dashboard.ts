import { app } from "./app.js";
import { common } from "./common.js";
import { showChoices } from "../dashboard/show.js";
import { capitalized, count, formatDays, list as joined, quote } from "./format.js";
import { lists } from "./lists.js";
import { records } from "./records.js";
import { type Noun, terms } from "./terms.js";

const { dashboard: place, widget, followUp, interaction, quiet, application, contact, view, note, reminder, block, task } = terms;

const followUpsDue = `${followUp.title.many} Due`;

const markDone = records.notes.markDone;

const pushTooltip = "Push to a Later Day";

const quietApplications = `${quiet.title} ${application.title.many}`;

const stickyNote = "Sticky Note";

const show = "Show";

const rows = { one: "Row", many: "Rows" };

const countWords: Readonly<Record<number, string>> = { 1: "one", 2: "two", 3: "three" };

const needYou = { one: "needs you", many: "need you" };

const later = {
  tooltip: "Follow Up Later",
  label: (name: string) => `Follow Up Later with ${name}`,
  error: `Couldn’t set the ${followUp.sentence.one}.`,
};

const since = (state: string) => (days: number) => (days === 0 ? common.when.today : `${formatDays(days)} ${state}`);

const gone = `This ${widget.sentence.one} doesn’t exist.`;

const opens = {
  open: (title: string) => `${common.open} ${title}`,
  openIn: (where: string) => `${common.open} in ${where}`,
};

const shows = (shown: Noun) => ({
  ...opens,
  gone: { title: records.page.notFound(shown), description: `This ${shown.sentence.one} doesn’t exist. Choose another one to show here.` },
});

const full = (max: number) => `The ${place.sentence} holds at most ${max} ${widget.sentence.many}.`;

export const dashboard = {
  kinds: {
    followUpsDue: {
      title: followUpsDue,
      description: `${capitalized(application.sentence.many)} and ${contact.sentence.many} with a ${followUp.sentence.one} due, most overdue first.`,
      shown: (n: number) => count(n, followUp.title),
      empty: { title: `No ${followUpsDue}`, description: `${capitalized(followUp.sentence.many)} show here on their date.` },
      loadError: common.loadError(followUp.title.many),
      done: {
        tooltip: markDone.tooltip,
        label: (name: string) => `Mark ${followUp.title.one} with ${name} as Done`,
        error: `Couldn’t mark the ${followUp.sentence.one} as done.`,
      },
      push: {
        tooltip: pushTooltip,
        label: (name: string) => `Push ${followUp.title.one} with ${name}`,
        error: `Couldn’t push the ${followUp.sentence.one}.`,
      },
    },
    reminders: {
      title: reminder.title.many,
      description: `${capitalized(note.sentence.many)} with a date, most overdue first, then the ones ahead.`,
      shown: (n: number) => count(n, reminder.title),
      empty: records.notes.empty.reminders,
      add: `New ${reminder.title.one}`,
      loadError: common.loadError(reminder.title.many),
      ...opens,
      done: { tooltip: markDone.tooltip, label: (title: string) => `Mark ${reminder.title.one} ${title} as Done`, error: markDone.error },
      push: {
        tooltip: pushTooltip,
        label: (title: string) => `Push ${reminder.title.one} ${title}`,
        error: `Couldn’t push the ${reminder.sentence.one}.`,
        submit: `Push ${reminder.title.one}`,
      },
    },
    quiet: {
      title: quietApplications,
      description: `${capitalized(application.sentence.many)} with nothing new past ${app.settings.quietDays.label}, longest ${quiet.sentence} first.`,
      shown: (n: number) => count(n, application.title),
      since: since(quiet.sentence),
      empty: { title: `No ${quietApplications}`, description: `${capitalized(application.sentence.many)} that go ${quiet.sentence} show here.` },
      loadError: common.loadError(quietApplications),
      log: { tooltip: "Log Nudge", label: (name: string) => `Log Nudge to ${name}` },
      later,
    },
    pipeline: {
      title: terms.pipeline.title,
      description: `${capitalized(application.sentence.many)} in each ${terms.stage.sentence.one}, with how many need you.`,
      needYou: (n: number) => count(n, needYou),
      tile: (stage: string, applications: number, needing: number) => [stage, count(applications, application.sentence), ...(needing > 0 ? [count(needing, needYou)] : [])].join(", "),
      empty: { title: lists.empty.none(application.title.many), description: lists.empty.noneBody(application.title.many) },
      loadError: common.loadError(application.title.many),
      ...opens,
    },
    recentInteractions: {
      title: `Recent ${interaction.title.many}`,
      description: `The latest ${interaction.sentence.many} that happened, newest first.`,
      shown: (n: number) => count(n, interaction.title),
      empty: { title: lists.empty.none(interaction.title.many), description: `${capitalized(interaction.sentence.many)} you log show here.` },
      loadError: common.loadError(interaction.title.many),
      ...opens,
    },
    today: {
      title: common.when.today,
      description: `${capitalized(common.near.today)}’s ${block.sentence.many} in time order.`,
      shown: (n: number) => count(n, block.title),
      empty: { title: `No ${block.title.many} ${common.when.today}` },
      openCalendar: `${common.open} ${app.nav.calendar}`,
      loadError: common.loadError(block.title.many),
      ...opens,
    },
    timeline: {
      title: "Timeline",
      description: `${capitalized(common.near.today)}’s hours as the ${app.nav.calendar} draws them, from the current hour.`,
      size: "Size",
      sizes: { compact: "Compact", tall: "Tall", day: "Full Day" },
      loadError: common.loadError(common.when.today),
      ...opens,
    },
    tasks: {
      title: task.title.many,
      description: `Open ${task.sentence.many}, overdue first, then by date, those with no date last.`,
      shown: (n: number) => count(n, task.title),
      empty: { title: `No Open ${task.title.many}`, description: `${capitalized(task.sentence.many)} you add show here until they’re done.` },
      loadError: common.loadError(task.title.many),
      ...opens,
    },
    goals: {
      title: terms.goal.title.many,
      description: `Each ${terms.goal.sentence.one} you have on, counted this week or last, with + and − on the ones you count yourself.`,
      week: "Week",
      thisWeek: "This Week",
      lastWeek: "Last Week",
      of: (counted: number, number: number) => `${counted} of ${number}`,
      more: (name: string) => `Count One for ${name}`,
      fewer: (name: string) => `Take One Off ${name}`,
      error: `Couldn’t change the count.`,
      replies: "Replies Received",
      tasksDone: `${task.title.many} Done`,
      noneDue: "None due",
      review: "Write a Review",
      reviewTitle: (day: string) => `Week of ${day}`,
      empty: { title: `No ${terms.goal.title.many} On`, description: `Switch ${terms.goal.sentence.many} on, or add your own, in Settings.` },
      settings: `${terms.goal.title.many} Settings`,
      loadError: common.loadError(terms.goal.title.many),
      ...opens,
    },
    stickyNote: {
      title: stickyNote,
      description: `One of your ${note.sentence.many}, to read and edit here.`,
      titleLabel: (title: string) => `${title} Title`,
      choose: `Choose a ${note.title.one}`,
      search: `Search ${note.title.many}`,
      noNotes: `No ${note.sentence.many} yet. Type a title to add one.`,
      more: (shown: number, total: number) => `${app.notifications.more(shown, total)} Search to find others.`,
      noText: "No text",
      noNote: { title: `No ${note.title.one} Chosen`, description: `Choose a ${note.sentence.one} to read and edit here.` },
      ...shows(note),
      loadError: common.loadError(note.title.one),
      choicesError: common.loadError(note.title.many),
      changed: {
        note: (name: string) => `${name} ${note.sentence.one} changed`,
      },
      errors: {
        note: `${note.title.one} must be a ${note.sentence.one}’s ID.`,
      },
    },
    savedView: {
      title: `Saved ${view.title.one}`,
      description: `The first rows of a saved ${view.sentence.one}, filtered and sorted as on its list.`,
      options: { view: view.title.one, show },
      shown: (n: number) => count(n, rows),
      shownCards: (n: number) => count(n, { one: "Card", many: "Cards" }),
      choose: `Choose a ${view.title.one}`,
      chooseAnother: `Choose Another ${view.title.one}`,
      search: `Search ${view.title.many}`,
      saveOne: (types: string) => `Save a ${view.title.one} in ${types}`,
      ...shows(view),
      noView: { title: `No ${view.title.one} Chosen`, description: `Choose a saved ${view.sentence.one} to show its rows here.` },
      noMatches: (types: string, name: string) => ({ title: lists.empty.noMatches, description: `No ${types} match ${quote(name)} right now.` }),
      columnMore: (n: number) => `${n} more`,
      previousColumn: "Previous Column",
      nextColumn: "Next Column",
      hiddenColumns: (n: number) => `${capitalized(lists.board.hidden(n))}.`,
      loadError: common.loadError(view.title.one),
      choicesError: common.loadError(view.title.many),
      errors: {
        view: `${view.title.one} must be a saved ${view.sentence.one}’s ID.`,
        show: `${show} must be ${joined(showChoices.map(String), "or")}.`,
      },
    },
  },

  show,

  days: {
    tomorrow: "Tomorrow",
    inDays: (n: number) => `In ${n} Days`,
    nextMonday: "Next Monday",
    dayLater: "1 Day Later",
    daysLater: (n: number) => `${n} Days Later`,
    weekLater: "1 Week Later",
    chooseDay: "Choose Day",
    day: "Day",
    set: `Set ${followUp.title.one}`,
    push: `Push ${followUp.title.one}`,
  },

  more: (shown: number, total: number) => `Showing ${shown} of ${total}.`,

  band: {
    label: "Summary",
    greeting: (part: string, name: string | undefined) => (name ? `Good ${part}, ${name}` : `Good ${part}`),
    due: (n: string) => `${n} due`,
    noCount: "–",
    nothingDue: "Nothing due",
    numbers: { due: "Due", active: `Active ${application.title.many}`, quiet: quietApplications },
  },

  empty: { title: `No ${widget.title.many}`, description: `${capitalized(widget.sentence.many)} you add show here.` },

  loadError: common.loadError(place.title),

  edit: {
    editDashboard: `Edit ${place.title}`,
    done: "Done",
    addWidget: `Add ${widget.title.one}`,
    reset: "Reset",
    discard: "Discard Changes",
    save: "Save Changes",
    discarded: "Changes discarded",
    resetDone: "Layout reset",
    width: "Width",
    widths: { 1: "One Column", 2: "Two Columns", 3: "Three Columns" },
    remove: "Remove",
    named: {
      width: (title: string) => `${title} Width`,
      remove: (title: string) => `Remove ${title}`,
      move: (title: string) => `Move ${title}`,
    },
    moving: {
      where: (place: number, count: number, zone: string | null, column: number | null) =>
        `at place ${place} of ${count}${zone === null ? "" : ` in ${zone}`}${column === null ? "" : `, column ${column}`}`,
      lifted: (title: string, where?: string) => `${title} picked up${where === undefined ? "" : ` ${where}`}.`,
      keys: "Arrow keys move it, Space or Enter drops it, and Escape puts it back.",
      moved: (where: string) => `Now ${where}.`,
      dropped: (title: string, where: string) => `${title} dropped ${where}.`,
      putBack: (title: string) => `${title} put back.`,
      outside: "Off the board. Dropping here puts it back.",
      top: (zone: string | null, column: number | null) => `Already at the top${zone === null ? "" : ` of ${zone}`}${column === null ? "" : `, column ${column}`}.`,
      bottom: (zone: string | null, column: number | null) => `Already at the bottom${zone === null ? "" : ` of ${zone}`}${column === null ? "" : `, column ${column}`}.`,
      left: "No column to the left.",
      right: "No column to the right.",
    },
    options: `${place.title} Options`,
    zones: { left: "Left Column", main: "Main", right: "Right Column" },
    layout: {
      title: "Layout",
      sides: { label: "Side Columns", none: "None", left: "Left", right: "Right", both: "Both" },
      columns: { label: "Main Columns", 1: "One", 2: "Two", 3: "Three" },
      heights: { label: `${widget.title.one} Heights`, even: "Even Rows", masonry: "Masonry", stacks: "Stacks" },
    },
    band: {
      title: "Top Band",
      show: { label: "Show", hidden: "Hidden", greeting: "Greeting", numbers: "Numbers", buttons: "Buttons" },
      look: { label: "Look", card: "Framed", page: "On Page" },
      buttons: { label: "Button Count", 1: "One", 2: "Two", 3: "Three" },
    },
    narrow: (picked: number, shown: number, folded: boolean) => {
      const columns = `${capitalized(countWords[picked] ?? String(picked))} columns show as ${countWords[shown] ?? shown}`;
      if (!folded) return `${columns} at this width.`;
      if (picked === shown) return "The Right Column shows in Main at this width.";
      return `At this width the Right Column shows in Main, and ${columns.toLowerCase()}.`;
    },
  },

  gallery: {
    onDashboard: `On ${place.title}`,
    full: (max: number) => `${full(max)} Remove one to add another.`,
  },

  settings: (title: string) => `${title} Settings`,

  unknownKind: widget.title.one,

  nth: (title: string, n: number) => `${title} ${n}`,

  changes: {
    named: (kind: string, title: string) => `${kind} ${quote(title)}`,
    optionsChanged: (name: string) => `${name} settings changed`,
    saved: `${place.title} layout changed`,
  },

  saveError: `Couldn’t save the ${place.sentence} layout.`,
  optionsError: `Couldn’t change the ${widget.sentence.one} settings.`,
  editGone: gone,

  errors: {
    oneChange: `Name one ${place.sentence} change.`,
    unknownChange: (name: string) => `Unknown ${place.sentence} change ${quote(name)}.`,
    options: `${widget.title.one} settings must be a set of named values.`,
    id: `Name the ${widget.sentence.one} by its ID.`,
    gone: `${gone} ${common.reload}`,
    full,
    layout: {
      layout: `A ${place.sentence} layout must be a set of named values.`,
      band: "Top band must be a set of named values.",
      widgets: `${widget.title.many} must be a list.`,
      widget: `Each ${widget.sentence.one} must be a set of named values.`,
      kind: `Name each ${widget.sentence.one}’s type.`,
      repeated: `Each ${widget.sentence.one} needs its own ID.`,
      choice: (name: string, choices: readonly (string | number)[]) => `${name} must be ${joined(choices.map(String), "or")}.`,
      names: {
        sides: "Side columns",
        columns: "Columns",
        heights: "Card heights",
        show: "Top band show",
        look: "Top band look",
        buttons: "Top band button count",
        width: "Width",
        home: "Home",
        stack: "Stack",
      },
    },
  },
} as const;
