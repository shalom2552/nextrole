// Addresses on the Fields & Lists page, built here only.
export const fieldsBasePath = "/fields";

export const listsSlug = "lists";
export const colorsSlug = "colors";
export const stagesSlug = "stages";
export const builtInSlug = "built-in";

// A section of the page other than Fields (Stages, Lists, Colors, Built-In).
export const fieldsSectionPath = (slug: string) => `${fieldsBasePath}/${slug}`;

export const fieldsPagePath = (entityType: string) => `${fieldsBasePath}/${entityType}`;

// A built-in field by its key, a custom one by its id.
export const fieldPath = (entityType: string, field: string) => `${fieldsPagePath(entityType)}/${field}`;

export const listsPath = fieldsSectionPath(listsSlug);

// A built-in list by its slug, a user list by its id.
export const listPagePath = (list: string) => `${listsPath}/${list}`;
