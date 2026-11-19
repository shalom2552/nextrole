import { common } from "./common.js";
import { terms } from "./terms.js";

const { color, pipeline, stage } = terms;

export const app = {
  appName: "NextRole",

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
    skipToContent: "Skip to content",
  },

  notFound: {
    pageTitle: "Page not found",
    title: "This page doesn't exist",
    description: "The link may be old or mistyped.",
    goTo: (label: string) => `Go to ${label}`,
  },

  placeholder: { title: "Coming soon", description: "This part of the app isn't built yet." },

  routeError: {
    title: "Couldn't show this page",
    wayOut: "Try again, or go to another page.",
    pageTitle: "Something went wrong",
  },

  undo: { error: "Couldn't undo.", button: common.undo },

  settings: {
    title: "Settings",
    sectionsLabel: "Settings sections",
    loadError: "Couldn't load settings",
    general: "General",
    appearance: "Appearance",
    pipeline: pipeline.title,
    mustBeObject: "Settings must be an object.",
    unknown: (key: string) => `Unknown setting: ${key}.`,
    wholeNumber: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
    mustBeOnOrOff: (label: string) => `${label} must be on or off.`,
    mustBeOneOfChoices: (label: string) => `${label} must be one of its choices.`,
    mustBeOneOfColors: (label: string) => `${label} must be one of its ${color.sentence.many}.`,
    accentColor: {
      label: `Accent ${color.sentence.one}`,
      description: "Used for buttons, switches and focus rings.",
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
      label: "Reduce motion",
      system: "System",
      systemDescription: "Follows your device's setting.",
      on: "On",
      onDescription: "Animations are off.",
      off: "Off",
      offDescription: "Animations play, even if your device asks for less.",
    },
    stageGraceMinutes: {
      label: `Merge quick ${stage.title.one} changes`,
      description: `Changing the ${stage.title.one} again within this time replaces the last history entry. 0 turns it off.`,
    },
  },
} as const;
