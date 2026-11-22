export const fieldsBasePath = "/fields";

export const listsSlug = "lists";
export const colorsSlug = "colors";
export const stagesSlug = "stages";
export const builtInSlug = "built-in";

export const fieldsSectionPath = (slug: string) => `${fieldsBasePath}/${slug}`;

export const fieldsPagePath = (entityType: string) => `${fieldsBasePath}/${entityType}`;

export const fieldPath = (entityType: string, field: string) => `${fieldsPagePath(entityType)}/${field}`;

export const listsPath = fieldsSectionPath(listsSlug);

export const listPagePath = (list: string) => `${listsPath}/${list}`;
