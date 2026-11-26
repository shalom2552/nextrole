import { common } from "./common.js";
import { quote } from "./format.js";
import { terms } from "./terms.js";

const { dashboard: place, widget } = terms;

export const dashboard = {
  kinds: {
    needsYou: { title: "Needs You" },
  },

  sizes: { 1: "Small", 2: "Medium", 3: "Large" },

  presets: {
    threeEven: "Three Even",
    wideCenter: "Wide Center",
    wideLeft: "Wide Left",
    wideRight: "Wide Right",
    twoEven: "Two Even",
  },

  settings: (title: string) => `${title} Settings`,

  widgetName: (title: string | undefined) => (title === undefined ? widget.title.one : `${title} ${widget.sentence.one}`),

  changes: {
    added: (name: string) => `${name} added`,
    removed: (name: string) => `${name} removed`,
    moved: (name: string) => `${name} moved`,
    resized: (name: string, size: string) => `${name} is now ${size}`,
    optionsChanged: (name: string) => `${name} settings changed`,
    presetSet: (preset: string) => `${place.title} layout set to ${preset}`,
    reset: `${place.title} layout reset`,
  },

  editError: `Couldn’t change the ${place.sentence} layout.`,
  resetError: `Couldn’t reset the ${place.sentence} layout.`,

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
    gone: `This ${widget.sentence.one} doesn’t exist. ${common.reload}`,
    full: (max: number) => `The ${place.sentence} holds at most ${max} ${widget.sentence.many}.`,
  },
} as const;
