import { common } from "./common.js";
import { terms } from "./terms.js";

export const goals = {
  title: terms.goal.title.many,
  of: (counted: number, number: number) => `${counted} of ${number}`,
  more: (name: string) => `Count One for ${name}`,
  fewer: (name: string) => `Take One Off ${name}`,
  countError: `Couldn’t change the count.`,
  loadError: common.loadError(terms.goal.title.many),
};
