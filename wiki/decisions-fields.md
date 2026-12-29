# Decisions: fields, lists and saved views

_Cap: 150 lines. List them: `grep -n '^## D' decisions-fields.md`._

Format and numbering: [decisions](decisions.md).

## D35 Record lists share one table, and one search, sort, filter and group function over the full list
- Why the function sits outside the table: phone rows, Kanban and widgets do not use the table. (user)
- A filter naming something deleted is kept in the URL and views, so Undo of the delete brings it back.

## D67 Built-in fields cannot be hidden, reordered or renamed
- Why: the user sees them as the system's own; custom fields come after them. (user)

## D68 Built-in fields are each type's core; everything else is a custom field
- LinkedIn, websites and most recurring values are custom fields; a fresh install brings editable starter fields. (user)

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
- Rejected: a join table per field, because fields are made at runtime.

## D73 Saved views are rows that store the whole list state except Search
- Search lives only in the URL, as on the Pipeline: typing it is no edit; a search stored by an older view is ignored.
- A view keeps parts naming deleted fields, for Undo; an unreadable part is skipped, never rewritten.
- Tab order is `saved_views.position`, All included; a list URL with no `view` opens the first tab, so the All tab always links `?view=all`.

## D75 Pipeline is a built-in saved view found by a key; kanban is a view type on every list
- Rejected: a deletable starter view, because once deleted `/pipeline` is an unsaved board.

## D78 Values the app's logic reads are a fixed-list field kind, not an Option list
- Why: the user could rename what logic reads (an Interaction's Type and Direction). (user)

## D80 A date filter can hold days from today, stored as `{ days }`
- Why: a saved view stays current on later days, and old filters read unchanged. (user)

## D112 One Tasks list field can name an option that marks done, kept in step with the tick both ways
- Why: statuses stay a normal custom list the user shapes, with no list to keep up; an untick empties the field. Logic reads the option id, never its name. (user)
- Rejected: an editable Stages-like Status list with open or done per status, because it is a new table and editor for little gain. (user)
