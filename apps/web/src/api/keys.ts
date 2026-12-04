import { applicationType, interactionType, noteType } from "@nextrole/shared";

export const entitiesKey = ["entities"];
export const customFieldsKey = ["custom-fields"];
export const filledCountsKey = ["custom-field-counts"];
export const userListsKey = ["user-lists"];
export const notificationsKey = [...entitiesKey, "notifications"];
export const waitingKey = [...entitiesKey, "waiting"];
export const recentInteractionsKey = [...entitiesKey, interactionType.slug, "recent"];
export const remindersKey = [...entitiesKey, noteType.slug, "reminders"];
export const noteChoicesKey = [...entitiesKey, noteType.slug, "choices"];
export const stageCountsKey = [...entitiesKey, applicationType.slug, "stage-counts"];
export const viewCutsKey = [...entitiesKey, "views", "cut"];
export const searchKey = [...entitiesKey, "search"];
export const archiveCountsKey = [...entitiesKey, "archive", "counts"];
