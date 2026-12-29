import { copy } from "@nextrole/shared";

export const taskName = (text: string | null | undefined) => text?.trim() || copy.common.components.richText.checklist;
