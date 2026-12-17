import { blockType, type FieldDefinition } from "@nextrole/shared";

export const blockField = (key: string) => blockType.fields.find((field) => field.key === key) as FieldDefinition;

export const nameField = blockField("name");
export const colorField = blockField("color");
export const linksField = blockField("links");
export const notesField = blockField("notes");
