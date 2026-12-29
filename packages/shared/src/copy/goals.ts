import { common } from "./common.js";
import { article, quote } from "./format.js";
import { terms } from "./terms.js";

const { goal } = terms;

export const goals = {
  title: goal.title.many,
  thisWeek: `${goal.title.many} This Week`,
  description: "Weekly numbers to aim for.",
  byYou: `Custom ${goal.title.many}`,
  byYouDescription: `${goal.title.many} you count yourself.`,
  applied: terms.application.title.many,
  messagesSent: "Messages Sent",
  tasksDone: `${terms.task.title.many} Done`,
  callsHeld: "Calls and Meetings",
  peopleAdded: `${terms.person.title.many} Added`,
  organizationsAdded: `${terms.organization.title.many} Added`,
  number: (label: string) => `Weekly ${label}`,
  name: "Name",
  add: `Add a ${goal.title.one}`,
  of: (counted: number, number: number) => `${counted} of ${number}`,
  more: (name: string) => `Count One for ${name}`,
  fewer: (name: string) => `Take One Off ${name}`,
  open: `${common.open} ${goal.title.many}`,
  openIn: `${common.open} in ${terms.planner.title}`,
  countError: `Couldn’t change the count.`,
  loadError: common.loadError(goal.title.many),
  ownLoadError: common.loadError(`Your ${goal.title.many}`),
  ticked: (name: string) => `One counted for ${quote(name)}`,
  unticked: (name: string) => `One taken off ${quote(name)}`,
  errors: {
    notObject: `${article(goal.sentence.one, { start: true })} ${goal.sentence.one} must be a set of named values.`,
    unknownKey: (key: string) => `Unknown ${goal.sentence.one} setting ${quote(key)}.`,
    onOrOff: `${article(goal.sentence.one, { start: true })} ${goal.sentence.one} must be on or off.`,
  },
};
