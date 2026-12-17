import { copy, type OptionListDefinition } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { fieldsSectionPath, listPagePath } from "./paths";

export const listEditPath = (definition: Pick<OptionListDefinition, "slug" | "ownSection">): string => (definition.ownSection ? fieldsSectionPath(definition.slug) : listPagePath(definition.slug));

export function editListAction(definition: OptionListDefinition): Action {
  const label = definition.ownSection ? copy.lists.board.editList(definition.title) : copy.optionLists.picker.editList;
  return { label, icon: SlidersHorizontalIcon, to: listEditPath(definition) };
}
