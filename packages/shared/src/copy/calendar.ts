import { terms } from "./terms.js";

export const calendar = {
  ofType: (type: string, label: string) => `${type} ${label}`,
  blockGone: `This ${terms.block.sentence.one} doesn’t exist.`,
};
