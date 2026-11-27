import { app } from "./app.js";
import { common } from "./common.js";
import { capitalized, count, quote } from "./format.js";
import { lists } from "./lists.js";
import { terms } from "./terms.js";

const { dashboard: place, widget, followUp, interaction, quiet, notification, application, contact, thread } = terms;

const needsYouTitles = {
  followUpDue: `${followUp.title.many} Due`,
  reply: "Replies Owed",
  quiet: `${quiet.title} ${thread.title.many}`,
  planned: `Planned ${interaction.title.many}`,
};

const needsYouTypes = { all: "All", ...needsYouTitles };

const waitingEmpty = {
  followUpDue: { title: `No ${needsYouTitles.followUpDue}`, description: `${capitalized(followUp.sentence.many)} show here on their date.` },
  reply: { title: `No ${needsYouTitles.reply}`, description: `${capitalized(thread.sentence.many)} waiting on your reply show here.` },
  quiet: { title: `No ${needsYouTitles.quiet}`, description: `${capitalized(thread.sentence.many)} that go ${quiet.sentence} show here.` },
};

const needYou = { one: "needs you", many: "need you" };

const since = (days: number) => (days === 0 ? app.notifications.when.today : count(days, common.days));

const gone = `This ${widget.sentence.one} doesn’t exist.`;

const full = (max: number) => `The ${place.sentence} holds at most ${max} ${widget.sentence.many}.`;

export const dashboard = {
  kinds: {
    needsYou: {
      title: "Needs You",
      titleBy: { option: "kinds", titles: needsYouTitles },
      description: `${capitalized(followUp.sentence.many)} due, replies owed, ${quiet.sentence} ${thread.sentence.many} and planned ${interaction.sentence.many}, newest first.`,
      type: "Type",
      types: needsYouTypes,
      shown: (n: number) => count(n, notification.title),
      empty: {
        all: { title: app.notifications.empty.title, description: `${capitalized(followUp.sentence.many)}, replies and ${quiet.sentence} ${thread.sentence.many} show here.` },
        ...waitingEmpty,
        planned: { title: `No ${needsYouTypes.planned}`, description: `Planned ${interaction.sentence.many} show here before they start.` },
      },
    },
    followUpsDue: {
      title: needsYouTitles.followUpDue,
      description: `${capitalized(application.sentence.many)} and ${contact.sentence.many} with a ${followUp.sentence.one} due, most overdue first.`,
      shown: (n: number) => count(n, followUp.title),
      empty: waitingEmpty.followUpDue,
      loadError: common.loadError(followUp.title.many),
    },
    waitingOnMe: {
      title: terms.waitingOnMe.title,
      description: `${capitalized(thread.sentence.many)} where they wrote last, oldest reply first.`,
      shown: (n: number) => count(n, thread.title),
      since,
      empty: { title: `No ${thread.title.many} ${terms.waitingOnMe.title}`, description: waitingEmpty.reply.description },
      loadError: common.loadError(thread.title.many),
    },
    quiet: {
      title: needsYouTitles.quiet,
      description: `${capitalized(thread.sentence.many)} ${terms.waitingOnThem.sentence} past ${app.settings.quietDays.label}, longest ${quiet.sentence} first.`,
      shown: (n: number) => count(n, thread.title),
      since,
      empty: waitingEmpty.quiet,
      loadError: common.loadError(thread.title.many),
    },
    pipeline: {
      title: terms.pipeline.title,
      description: `${capitalized(application.sentence.many)} in each ${terms.stage.sentence.one}, with how many need you.`,
      needYou: (n: number) => count(n, needYou),
      tile: (stage: string, applications: number, needing: number) =>
        [stage, count(applications, application.sentence), ...(needing > 0 ? [count(needing, needYou)] : [])].join(", "),
      empty: { title: lists.empty.none(application.title.many), description: lists.empty.noneBody(application.title.many) },
      loadError: common.loadError(application.title.many),
    },
    recentInteractions: {
      title: `Recent ${interaction.title.many}`,
      description: `The latest ${interaction.sentence.many} that happened, newest first.`,
      shown: (n: number) => count(n, interaction.title),
      empty: { title: lists.empty.none(interaction.title.many), description: `${capitalized(interaction.sentence.many)} you log show here.` },
      loadError: common.loadError(interaction.title.many),
    },
  },

  show: "Show",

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

  changes: {
    added: (name: string) => `${name} added`,
    removed: (name: string) => `${name} removed`,
    moved: (name: string) => `${name} moved`,
    resized: (name: string, size: string) => `${name} width set to ${size}`,
    optionsChanged: (name: string) => `${name} settings changed`,
    presetSet: (preset: string) => `${place.title} layout set to ${preset}`,
    reset: `${place.title} layout reset`,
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
  },
} as const;
