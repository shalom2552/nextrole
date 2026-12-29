# Decisions: Applications, Interactions, Notes and the Profile

_Cap: 150 lines. List them: `grep -n '^## D' decisions-records.md`._

Format and numbering: [decisions](decisions.md).

## D74 An Application's Stage is its newest Stage history entry
- So editing history can move the Stage, and the last entry cannot be deleted.

## D76 An Interaction is a record type with built-in links to Contacts, Applications and Organizations
- Why a record type: its pages, views and custom fields come from the generic pages (decisions D32). (user)
- At least one link is required; deleting its last linked record deletes it too, with one Undo. (user)

## D77 Some built-in fields are computed and read-only: an Interaction's name, Last Contact, Applied
- Applied is read from Stage history and never stored; its picker edits that entry. (user)
- Rejected: a stored Applied date, because it could disagree with the history. (user)

## D87 The Profile is one row in its own typed table, apart from Settings
- Why: the user chose its own record, one checked column per field (2026-11-29). (user)
- Rejected: fields on the settings row, because every records read, which reads settings, would carry the pitch, and Roles and Locations could not be links.
- Rejected: one JSON value, because the database stops checking types (decisions D19).

## D88 Notes are a record type with a Notes page; a Reminder is a Note with a date
- Why: the user asked for a Notes page of cards, where a Note with a date, time and repeat is a Reminder (2026-11-29). (user)
- The Notes page is its own list screen, the `list` web part, against decisions D32's "no pages per entity": routes, record and New pages, undo and custom fields stay generic, and its search runs the decisions-fields D35 function.
- Done moves a repeating Reminder to its next date. (user)
- Rejected: a separate Reminders type on the generic list, because it gives no Notes page, and moving to Notes later rewrites the type, page and seed.
- Rejected: one thing where a Follow-Up is a Reminder on a record, because the user kept them two things and Follow-Ups unchanged. (user)
- Rejected: a cards view type on every list with the segments as built-in views, because it is bigger and the list toolkit is heavier than one page of cards needs.
