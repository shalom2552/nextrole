import { app } from "./app.js";
import { common } from "./common.js";
import { showChoices } from "../dashboard/show.js";
import { capitalized, count, formatDays, list as joined, quote } from "./format.js";
import { lists } from "./lists.js";
import { records } from "./records.js";
import { type Noun, terms } from "./terms.js";

const { dashboard: place, widget, followUp, interaction, quiet, application, contact, thread, view, note, reminder } = terms;

const followUpsDue = `${followUp.title.many} Due`;

const markDone = records.notes.markDone;

const pushTooltip = "Push to a Later Day";

const quietThreads = `${quiet.title} ${thread.title.many}`;

const waitingThreads = `${thread.title.many} ${terms.waitingOnMe.title}`;

const stickyNote = "Sticky Note";

const show = "Show";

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
        done: (title: string, when: string) => `${reminder.title.one} ${quote(title)} pushed to ${when}`,
      },
    },
    waitingOnMe: {
      title: terms.waitingOnMe.title,
      description: `${capitalized(thread.sentence.many)} where they wrote last, oldest reply first.`,
      shown: (n: number) => count(n, thread.title),
      since: since(terms.waiting.sentence),
      empty: { title: `No ${waitingThreads}`, description: `${capitalized(thread.sentence.many)} waiting on your reply show here.` },
      loadError: common.loadError(waitingThreads),
      log: { tooltip: "Log Reply", label: (name: string) => `Log Reply to ${name}` },
      later,
    },
    quiet: {
      title: quietThreads,
      description: `${capitalized(thread.sentence.many)} ${terms.waitingOnThem.sentence} past ${app.settings.quietDays.label}, longest ${quiet.sentence} first.`,
      shown: (n: number) => count(n, thread.title),
      since: since(quiet.sentence),
      empty: { title: `No ${quietThreads}`, description: `${capitalized(thread.sentence.many)} that go ${quiet.sentence} show here.` },
      loadError: common.loadError(quietThreads),
      log: { tooltip: "Log Nudge", label: (name: string) => `Log Nudge to ${name}` },
      later,
    },
    pipeline: {
      title: terms.pipeline.title,
      description: `${capitalized(application.sentence.many)} in each ${terms.stage.sentence.one}, with how many need you.`,
      needYou: (n: number) => count(n, needYou),
      tile: (stage: string, applications: number, needing: number) =>
        [stage, count(applications, application.sentence), ...(needing > 0 ? [count(needing, needYou)] : [])].join(", "),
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
    stickyNote: {
      title: stickyNote,
      description: `One of your ${note.sentence.many}, to read and edit here.`,
      titleLabel: (title: string) => `${title} Title`,
      choose: `Choose a ${note.title.one}`,
      search: `Search ${note.title.many}`,
      noNotes: `No ${note.sentence.many} yet. Type a title to add one.`,
      more: (shown: number, total: number) => `${app.notifications.more(shown, total)} Search to find others.`,
      noText: "No text",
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
      shown: (n: number) => count(n, { one: "Row", many: "Rows" }),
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

  empty: { title: `No ${widget.title.many}`, description: `${capitalized(widget.sentence.many)} you add show here.` },

  loadError: common.loadError(place.title),

  sizes: { 1: "One Column", 2: "Two Columns", 3: "Full Width" },

  edit: {
    editDashboard: `Edit ${place.title}`,
    addWidget: `Add ${widget.title.one}`,
    done: "Done",
    sizeLetters: { 1: "S", 2: "M", 3: "L" },
    moveEarlier: "Move Earlier",
    moveLater: "Move Later",
    moveUp: "Move Up",
    moveDown: "Move Down",
    remove: `Remove ${widget.title.one}`,
    named: {
      width: (title: string) => `${title} Width`,
      moveEarlier: (title: string) => `Move ${title} Earlier`,
      moveLater: (title: string) => `Move ${title} Later`,
      moveUp: (title: string) => `Move ${title} Up`,
      moveDown: (title: string) => `Move ${title} Down`,
      remove: (title: string) => `Remove ${title}`,
    },
    layout: `${place.title} Layout`,
    twoColumns: "Three-column layouts show as two even columns at this width.",
    resetLayout: "Reset Layout",
    resetUnavailable: "Already the default layout.",
  },

  gallery: {
    description: `New ${widget.sentence.many} go at the end of the ${place.sentence}.`,
    onDashboard: `On ${place.title}`,
    full: (max: number) => `${full(max)} Remove one to add another.`,
  },

  presets: {
    threeEven: "Three Even",
    wideCenter: "Wide Center",
    wideLeft: "Wide Left",
    wideRight: "Wide Right",
    twoEven: "Two Even",
  },

  settings: (title: string) => `${title} Settings`,

  unknownKind: widget.title.one,

  nth: (title: string, n: number) => `${title} ${n}`,

  changes: {
    named: (kind: string, title: string) => `${kind} ${quote(title)}`,
    added: (name: string) => `${name} added`,
    removed: (name: string) => `${name} removed`,
    moved: (name: string) => `${name} moved`,
    resized: (name: string, size: string) => `${name} width set to ${size}`,
    optionsChanged: (name: string) => `${name} settings changed`,
    presetSet: (preset: string) => `${place.title} layout set to ${preset}`,
    reset: `${place.title} layout reset`,
    saved: `${place.title} layout changed`,
  },

  editError: `Couldn’t change the ${place.sentence} layout.`,
  resetError: `Couldn’t reset the ${place.sentence} layout.`,
  editGone: gone,

  errors: {
    oneChange: `Name one ${place.sentence} change.`,
    unknownChange: (name: string) => `Unknown ${place.sentence} change ${quote(name)}.`,
    add: `An added ${widget.sentence.one} must be a set of named values.`,
    kind: `Name the type of ${widget.sentence.one} to add.`,
    span: (max: number) => `Width must be a number from 1 to ${max}.`,
    options: `${widget.title.one} settings must be a set of named values.`,
    id: `Name the ${widget.sentence.one} by its ID.`,
    moveTo: `Name the ${widget.sentence.one} whose place it takes.`,
    preset: (name: string) => `Unknown layout ${quote(name)}.`,
    gone: `${gone} ${common.reload}`,
    full,
    layout: {
      layout: `A ${place.sentence} layout must be a set of named values.`,
      band: "Top band must be a set of named values.",
      widgets: `${widget.title.many} must be a list.`,
      widget: `Each ${widget.sentence.one} must be a set of named values.`,
      kind: `Name each ${widget.sentence.one}’s type.`,
      repeated: `Each ${widget.sentence.one} needs its own ID.`,
      sideStack: `A ${widget.sentence.one} in a side column must have stack 0.`,
      choice: (name: string, choices: readonly (string | number)[]) => `${name} must be ${joined(choices.map(String), "or")}.`,
      names: {
        sides: "Side columns",
        columns: "Columns",
        heights: "Card heights",
        show: "Top band show",
        look: "Top band look",
        buttons: "Top band buttons",
        width: "Width",
        home: "Home",
        stack: "Stack",
      },
    },
  },
} as const;
