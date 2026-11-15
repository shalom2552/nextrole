# Fields & lists: flow friction

> [!WARNING]
> Input to decisions D71; where they differ, D71 wins. Labels and toast text here are placeholders, not copy: final text follows the Formats in `wiki/ui.md`. Decision numbers below that are no longer in `wiki/decisions.md` moved to `wiki/ui.md`.

Date: 2026-11-15. Branch `feat/phase1`, working tree, mid B1/B2. Read-only review of flows and steps, not looks. Does not repeat `fields-ux-sweep.md` (drifts, copy) or `lists-page-options.md` (list sheet, D70). Checked in code and in the live app (desktop 1440, phone 390; script `.browser/ux-flows/walk.mjs`).

## The two questions

### 1. Type change with nothing lost

Today: Type menu, pick, a "Change type" view opens, it says "No values will be lost.", press "Change type". That is 3 taps where 1 would do, and the view guards nothing.

Is instant now safe? Yes.

- The api checks again inside the write. A PATCH with no `lost` means "expect none" (`routes.ts` `splitBody`); if anything would clear, `convert` throws `LossesChanged` and the api answers 409 without writing (`store.ts` `convert`). A stale count can no longer clear values by surprise.
- The change is one journal entry, and undo restores the converted values (`routes.test.ts` "a kind change converts every value … and undo restores them").
- The sheet already does this for List, Allow multiple, Include time, Min and Max (`FieldSheet.tsx` `save`: preview, push the view only when values would clear, else save). Type is the only setting that always pushes.

Proposed: Type goes through the same `save` path. Preview, then: nothing lost, save at once with an Undo toast; something lost, push the view as today. On a 409, push the view. Two small changes:

- `usePatchCustomField` offers Undo only when `lost` is not empty. A type change should always offer it, since a no-loss change still rewrites values (5 becomes "5").
- The toast says `Edited field "Founded"`. Say what happened: `"Founded" is now Text`.

Select is the exception: it needs a list first, so it keeps a pushed step (see 2).

Others: Airtable converts in place and warns only when data may be cleared; users undo with Ctrl+Z ([Airtable community](https://community.airtable.com/other-questions-13/serious-bug-with-field-type-changes-18663)). HubSpot asks for a checkbox confirm only for text to dropdown ([HubSpot](https://knowledge.hubspot.com/properties/create-and-edit-properties)). Notion changes type at once (seen in use; its docs do not say).

### 2. No "New list" in the List picker

Yes, a gap, and a dead end: to use a new set of choices you leave the sheet, but the Lists page has no New list either (R10/R11 not built; `customFieldLists` is a fixed set in shared).

Others: Notion, Airtable and Attio have no shared lists at all. A select field owns its options and you type them right in the field or cell ([Notion](https://www.notion.com/help/database-properties), [Airtable](https://support.airtable.com/docs/single-select-field), [Attio](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes)). Linear creates a label by typing its name in the label picker ([Linear](https://linear.app/docs/labels)). HubSpot defines options on the property; changing text to dropdown turns each distinct text into an option ([HubSpot](https://knowledge.hubspot.com/properties/create-and-edit-properties)). Salesforce, the one app with shared sets like ours, asks at field creation: use a global value set, or enter values ([Salesforce](https://help.salesforce.com/s/articleView?id=platform.fields_creating_global_picklists.htm&language=en_US&type=5)).

Proposed: the List picker (sheet, New field, Change type view) ends with "New list" above "Edit list". It creates a list named after the field and opens its editor in the sheet, focus in Add option. Needs R10.

## Flow table

| Flow | Today's steps | Friction | Proposed fix | Leading apps | Cost |
| --- | --- | --- | --- | --- | --- |
| Type change, nothing lost | Type, pick, view "No values will be lost.", Change type | A confirm that guards nothing; 2 extra taps | Save at once, Undo toast naming the new type; view only when values clear (above) | Airtable, Notion change in place ([Airtable](https://community.airtable.com/other-questions-13/serious-bug-with-field-type-changes-18663)) | low |
| Type change to Select | Type, Select, view, List picker, pick, Change type | Must pick an existing list; Text to Select clears every text not in that list (D68 seeding not built) | Default to "New list" named after the field, seeded with the distinct text values; an existing list stays one tap away | HubSpot turns each distinct text into an option ([HubSpot](https://knowledge.hubspot.com/properties/create-and-edit-properties)) | med (needs R10) |
| List picker in field sheet | List, menu of lists, Edit list | No New list; Edit list leaves the sheet (a `Link`, `FieldSettings.tsx`; D70 fixes) | "New list" row; Edit list pushes the editor (D70) | Linear creates from the picker ([Linear](https://linear.app/docs/labels)) | low after R10 |
| New field, Select | Name, Type, Select, List, pick, Create field; sheet opens; Allow multiple there | Must know lists exist; multi-select needs a second stop in the sheet | List defaults to "New list (Name)"; editor opens after Create. Allow multiple row in New field when Select | Notion, Airtable have Multi-select as its own type and options inline ([Notion](https://www.notion.com/help/database-properties)) | med |
| New field, other types | Name, Type, Create field; sheet opens | Fine. Enter in Name submits (LineInput). Opening the sheet after shows the result | Keep | Attio, Airtable open the field after create | none |
| Record OptionPicker, add a choice | 7+ options: type in "Search or create", Create “x”. 6 or fewer: no search, so Edit list, Add option, back, pick | Dead end on small lists: Location (6) and Other offices (6) have no create in the live app (`searchFrom = 6`) | Always show the search on desktop; on phone show a "Create…" row or the search without autofocus, so the keyboard stays down | Notion, Airtable, Linear: type in the picker, Enter creates ([Airtable](https://support.airtable.com/docs/single-select-field)) | low |
| Allow multiple off | Switch, preview, view only if multi values would clear | Fine | Keep; Undo toast already when values clear | Attio: a setting on the attribute | none |
| Min, Max, Include time | Edit, Enter or leave, preview, view only on loss | Fine. The toast says "Edited field …" not what changed | Toast names the change | | low |
| Show in table | Switch | Toast "Edited field X" per toggle, no Undo | Name the change, or no toast for a plain switch (it is visible at once) | Notion toggles columns silently | low |
| Delete field | Delete field; values exist: confirm; then Undo toast | Confirm and Undo both guard it | Keep the confirm (data across many records, rare action). Drop it if you want one rule: Undo only | Attio, HubSpot confirm; Notion keeps deleted properties to restore | low |
| Delete an option in use | Row menu or delete, confirm, must pick a replacement | No way to just clear it: an optional field like Industry forces a move to another option | Add "Clear from N records" next to Move to, except lists that must hold a value (Stage) | Attio: deleting an option removes its data ([Attio](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes)); Notion same | med |
| Add option | Type, Enter; focus stays | Phone key says "done" (`nativeInput.text`), which reads as close | `enterKeyHint: "enter"` or "next" on Add option | Notion: Enter adds and stays | low |
| Rename, reorder option | Press name, type, Enter; drag handle (keyboard too) | Fine | Keep | | none |
| Undo toasts | One toast per write, Undo only when values clear | Labels are generic ("Edited field"); a no-loss type change has no Undo | Toast says the change; every type change undoable | Linear and Notion toasts name the action | low |
| Phone | Field sheet is a drawer; menus are popovers inside it | Fine in the walk. Focus goes to body after close (known, index Open) | Keep; focus return stays the known item | | none |

## Ranked

1. Type change saves at once when nothing is lost, with Undo and a toast that names the new type. Low cost, the user's own example, safe given the api check.
2. OptionPicker always offers create, including lists of 6 or fewer. Low cost, removes a dead end on every record page.
3. "New list" in every List picker, and New field's Select defaulting to a new list named after the field. Ships with R10/R11.
4. Text to Select seeds a new list from the distinct values (D68, not built), instead of clearing values not in an existing list.
5. Toast labels that say what changed ("Founded" is now Text, Show in table on).
6. Allow multiple in New field when Type is Select.
7. "Clear from N records" when deleting an option in use, for optional lists.
8. Add option key hint "enter" instead of "done".

## Calls for the user

1. Select in New field: default to a new list named after the field (Notion feel, lists stay out of the way), or ask for an existing list first (today)?
2. Delete field with values: keep the confirm plus Undo, or Undo only?
3. Show in table and other plain switches: toast every change, or only changes that clear values?
4. Deleting an option in use on an optional list: offer "Clear" beside "Move to"?
