export const showChoices = [5, 10, 20] as const;

export const noteHeights = ["fit", "small", "large"] as const;

export type NoteHeight = (typeof noteHeights)[number];

export const showMax = Math.max(...showChoices);
