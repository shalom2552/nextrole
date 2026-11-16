// Addresses on the Fields & lists page, built here only.
export const fieldsBasePath = "/fields";

export const listsSlug = "lists";

export const fieldsPagePath = (entityType: string) => `${fieldsBasePath}/${entityType}`;

// A built-in field by its key, a custom one by its id.
export const fieldPath = (entityType: string, field: string) => `${fieldsPagePath(entityType)}/${field}`;

export const listsPath = `${fieldsBasePath}/${listsSlug}`;

// A built-in list by its slug, a user list by its id.
export const listPagePath = (list: string) => `${listsPath}/${list}`;
