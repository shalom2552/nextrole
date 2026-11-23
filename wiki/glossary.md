# Glossary

_Kind: current. Cap: 80 lines._

Terms are the user's unless a line names code. Terms for features not built yet say what the user asked for.

**Application**: one candidacy at an Organization, from first interest to outcome; the hub of the job hunt. Applying again later is a new Application. _Avoid_: Role, Opportunity, Job.

**Organization**: any org in the job hunt (employer, bootcamp, agency, ...), with one Kind. Any kind can have Applications. _Avoid_: Company, org-type Contact.

**Contact**: a person in the network, with or without an Organization; always a person. On an Application the section reads "People". _Avoid_: Person, Lead.

**Stage**: a user-editable pipeline column an Application sits in. _Avoid_: Status, Column.

**Stage category**: the fixed meaning behind a Stage: `open` (not applied yet), `active` (applied through offer), `won`, `lost`. Stats and waiting logic read it, never the Stage name.

**Stage history**: the dated Stages an Application has been in; an **entry** is one Stage and when it was entered (decisions D74). **Merge Stage Changes** is the setting that makes a quick second change correct the entry. _Avoid_: Activity, Timeline, Status history.
**Applied**: when an Application was applied, read from its Stage history (decisions D77); empty while it sits in an open Stage. Not the Stage of that name. _Avoid_: Date Applied, Applied On.

**Waiting**: who acts next on an Application or Contact (`waiting`), from the latest Interaction's direction, the Follow-Up and an Application's latest Stage change; a Contact's reads every Interaction with it (decisions D81). States: Follow-Up Due, **Waiting on Me**, Quiet, **Waiting on Them**, and on Applications only **Not Started** (nothing logged, in an open Stage) and **Closed** (a `won` or `lost` Stage, not Archived). A Contact with no Interactions has none ("Not in Touch Yet"). _Avoid_: Ball in court.
**Follow-Up**: a date, with an optional time and note, on an Application or Contact. Before it the record is Waiting on Them, from it **Follow-Up Due** ("Follow-Up 3d Overdue" after that day). Logging about the record clears it. _Avoid_: Follow-up, Reminder, Snooze, Task.
**Quiet**: Waiting on Them past Quiet After days since the last outgoing touch, with no Follow-Up and no planned Interaction. _Avoid_: Ghosted (a `lost` Stage).
**Relevance**: the default sort of Applications and Contacts: Waiting state, then latest activity; no direction. _Avoid_: Priority.

**Role**: a kind of work, an option of the one Roles list: what job an Application is for, and what a Contact does at an Organization. _Avoid_: Job title, Position.
**Hiring role**: a Contact's part in one Application's hiring (recruiter, interviewer, ...), set on the link between them. _Avoid_: Role.

**Interaction**: one dated touch with Contacts and/or about Applications or Organizations, with a kind (message, call, meeting), a medium from an Option list and a direction. Drives Waiting, Quiet and response stats. _Avoid_: Touch, Activity, Message, Reply.
**Medium**: how an Interaction went (email, LinkedIn, in person, ...), an option of the Mediums list (`mediums`). _Avoid_: Channel (a Source's).
**Planned Interaction**: an Interaction dated in the future (`isPlanned`). A record's Interactions card (the timeline in #21) lists it under Upcoming, soonest first, above the past ones. _Avoid_: Scheduled, Reminder.
**Last Contact**: when the latest Interaction linked to that Contact or Application itself took place, planned ones left out (`lastContact`). _Avoid_: Last activity, Last touch.
**Log button**: one of the one-tap buttons on a record's Interactions card, one per kind, that logs an Interaction now in the direction the line beside them shows, a Meeting always as yours, linked to that record (`LogButtons`). _Avoid_: Quick add.

**Interview step**: one step of an Application's hiring process, added as it becomes known. _Avoid_: Round, Stage.

**Tag**: a user-defined label from one global set, usable on any entity. _Avoid_: Category, Label.

**Calendar**: the one editable time view (Day, Week, Month) of every dated item; also a view type on any list with a date. _Avoid_: Schedule.

**Routine**: the per-weekday template of Blocks; a single day can be edited without changing it. _Avoid_: Schedule.
**Block**: a timed slot with a focus ("Outreach 09:00-10:00"), optionally a Target, notes and links to any entity. _Avoid_: Time block, Slot.
**Target**: a count a Block aims for, counted from real activity where the Block maps to one, by hand otherwise. _Avoid_: Goal, Quota.

**Task**: a to-do, one-off or recurring, on a day or inside a Block; may link to any entity. _Avoid_: Todo, Action item.

**Document**: a file in the one Docs library, with a kind and versions; a link to it pins one version. _Avoid_: Attachment, File.
**CV**: a Document of kind CV; an Application links to the exact version sent. _Avoid_: Resume.

**Project**: one of the user's own projects, kept as a reference to link and pitch. Not managed: no status or to-dos. _Avoid_: Portfolio item.

**Source**: how an Application came about: a channel plus optionally the referring Contact. Not built in: starter fields over an ordinary list. (2026-11-18) _Avoid_: Origin.

**Starter field**, **starter option**: a custom field or list option a fresh install brings (`starterFields`, `starterOptions`); ordinary in every way. _Avoid_: preset, default field.

**Option list**: a user-editable list of values a field picks from (Stages, Roles, Organization Kinds, ...). _Avoid_: Enum, Lookup, Dropdown.

**Fixed list**: values the app's logic reads, declared in code (`fixedLists`) and shown read-only under Built-In. _Avoid_: Option list, Enum.

**Fields & Lists**: the config page for fields, Stages, Lists, Colors and Built-In. The design and old commits call it Customize. _Avoid_: Customize.

**Colors**: the editable set every colored thing picks from; `palette` in code. Capitalized only as the place. _Avoid_: Theme.

**Mention**: an @ reference to a record inside rich text; the record lists who mentions it under "Mentioned In". _Avoid_: Tag, Link (a set relation between two records).

**UI label**: where the UI word differs from the code name (`kind` shows as "Type", `list` as "List", `several` as "Allow Multiple", `palette` as "Colors"). Code names never show as text.

**Custom field**: a field the user adds to an entity type; works as a built-in does everywhere. _Avoid_: Property, Attribute.

**Saved view**: a named list state kept per entity type (decisions D73). "All" is the unsaved default. _Avoid_: Filter set, Preset, Layout.
**Built-in view**: a saved view the app declares in code (`builtInViews`) and finds by its `key`; it cannot be deleted or renamed and is not an Applications tab. Pipeline is the one. _Avoid_: Starter view, Default view.

**View type**: how a list draws its records: table or kanban, calendar later. A kanban draws one column per value of a single-option or checkbox field. The Pipeline is the built-in kanban of Applications by Stage. _Avoid_: Layout, Mode.

**Widget**: one Dashboard tile, added, moved and resized by the user. _Avoid_: Card, Panel.

**Planner**: the Workspace page for planning one week (decisions D51). _Avoid_: Schedule, Week view.

**Archived**: a record hidden by default, never deleted, restorable (decisions D52). _Avoid_: Deleted, Closed.

**Notification**: an in-app inbox item saying something needs the user (Follow-Up Due, Quiet, reply owed), derived from the data. _Avoid_: Alert.
