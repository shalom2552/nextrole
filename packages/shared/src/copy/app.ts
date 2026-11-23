import { common } from "./common.js";
import { capitalized, quote } from "./format.js";
import { terms } from "./terms.js";

const { color, pipeline, stage } = terms;

const appName = "NextRole";

export const app = {
  appName,
  tabTitle: (parts: readonly string[]) => [...parts, appName].join(" - "),

  nav: {
    workspace: "Workspace",
    collections: "Collections",
    dashboard: "Dashboard",
    calendar: "Calendar",
    pipeline: pipeline.title,
    docs: "Docs",
    stats: "Stats",
    settings: "Settings",
    main: "Main",
    more: "More",
    moreTitle: "More",
    skipToContent: "Skip to Content",
    hideSidebar: "Hide Sidebar",
    showSidebar: "Show Sidebar",
  },

  notFound: {
    pageTitle: "Page Not Found",
    title: "Page Not Found",
    description: "The link may be old or mistyped.",
    goTo: (label: string) => `Go to ${label}`,
  },

  placeholder: { title: "Coming Soon", description: "This page isn’t built yet." },

  routeError: {
    title: "Couldn’t Show This Page",
    wayOut: "Try again, or go to another page.",
    pageTitle: "Something Went Wrong",
  },

  undo: { error: "Couldn’t undo.", redoError: "Couldn’t redo.", button: common.undo },

  settings: {
    title: "Settings",
    sectionsLabel: "Settings Sections",
    loadError: "Couldn’t Load Settings",
    general: "General",
    appearance: "Appearance",
    pipeline: pipeline.title,
    mustBeObject: "Settings must be a set of named values.",
    unknown: (key: string) => `Unknown setting ${quote(key)}.`,
    wholeNumber: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
    mustBeOnOrOff: (label: string) => `${label} must be on or off.`,
    mustBeOneOfChoices: (label: string) => `${label} must be one of its choices.`,
    mustBeOneOfColors: (label: string) => `${label} must be one of its ${color.sentence.many}.`,
    minutes: { one: "minute", many: "minutes" },
    days: { one: "day", many: "days" },
    accentColor: {
      label: `Accent ${color.title.one}`,
      white: "White",
      blue: "Blue",
      purple: "Purple",
      pink: "Pink",
      red: "Red",
      orange: "Orange",
      green: "Green",
      teal: "Teal",
    },
    reduceMotion: {
      label: "Reduce Motion",
      system: "System",
      on: "On",
      onDescription: "Animations are off.",
      off: "Off",
      offDescription: "Animations play, even if your device asks for less.",
    },
    stageGraceMinutes: {
      label: `Merge ${stage.title.one} Changes`,
      description: "Changes within this time merge into one history entry. 0 turns it off.",
    },
    quietDays: {
      label: `${terms.quiet.title} After`,
      description: `${capitalized(terms.waitingOnThem.sentence)} turns to ${terms.quiet.sentence} after this many days with nothing new.`,
    },
  },
} as const;
