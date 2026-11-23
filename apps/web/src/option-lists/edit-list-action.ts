import { copy, type OptionListDefinition } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { fieldsSectionPath, listPagePath } from "./paths";

export function editListAction(definition: OptionListDefinition): Action {
  return definition.ownSection
    ? { label: copy.lists.board.editList(definition.title), icon: SlidersHorizontalIcon, to: fieldsSectionPath(definition.slug) }
    : { label: copy.optionLists.picker.editList, icon: SlidersHorizontalIcon, to: listPagePath(definition.slug) };
}
