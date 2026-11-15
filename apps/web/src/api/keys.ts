// Query keys more than one feature reads or invalidates. A key used by one feature stays in that feature's api file.
// Links, mentions and searches key under `entitiesKey`, so every entity write and undo refreshes them.
export const entitiesKey = ["entities"];
export const customFieldsKey = ["custom-fields"];
export const userListsKey = ["user-lists"];
