# Glossary

_Kind: current. Cap: 80 lines._

**Application**: one candidacy at a Company, from first interest to outcome; the hub of the job hunt. May name a Role and link, or none (e.g. a referral not yet mapped to an opening). One referral mapped to two openings is two Applications. Applying again to the same opening later is a new Application. (user; "a role title" became "a Role" by the user's word of 2026-11-19, see Role) _Avoid_: Role, Opportunity, Job.

**Organization**: any org in the job hunt, with one kind in its Kind field, picked from the Organization Kinds Option list (employer, academy/bootcamp, course, association, recruiting agency, ...). Any Organization can have Applications, whatever its kind. (user) _Avoid_: Company (casual synonym for an employer only), org-type Contact.

**Contact**: a person in the job-hunt network, with or without an Organization. Built in: Name, Kind (one, from the Contact Kinds Option list), Email, Phone and Notes; anything else (LinkedIn, location) is a Custom field. Links to any number of Organizations, each with an optional Role from the Roles Option list. Always a person; the Contacts list is everyone, like a phone's contacts app. (user) Also links to any number of Applications, each with an optional Hiring role. UI label only: an Application's Contacts section reads "People", as the design shows. _Avoid_: Person, Lead.

**Stage**: a user-editable pipeline column an Application sits in (add, rename, reorder, color). (user) _Avoid_: Status, Column.

**Stage category**: the fixed meaning behind every Stage: `open` (not applied yet, e.g. Wishlist), `active` (applied through offer), `won` (accepted), `lost` (rejected, ghosted, withdrawn, declined). Stats and waiting logic read the category, never the Stage name. (user)

**Stage history**: the dated list of Stages an Application has been in, newest first, shown as a card on its page; an **entry** is one Stage and when the Application entered it. The Application's Stage is the newest entry's (decisions D74). **Merge Stage Changes** is the setting (`stageGraceMinutes` in code) that makes a Stage change soon after the last one correct that entry instead of adding one. _Avoid_: Activity, Timeline, Status history; Stage change grace, Stage fix window.

**Waiting on me / Waiting on them**: who must act next in a thread: an Application in an `open` or `active` Stage, or a Contact's personal thread (Interactions with them not about any Application). Derived from the latest Interaction's direction, overridden by a Follow-up. (user) _Avoid_: Ball in court.

**Follow-up**: a date, optionally with a time and a short note, on an Application or Contact, to act on it then. Before it the thread is Waiting on them, from it Waiting on me. (user) _Avoid_: Reminder, Snooze, Task (a Task is a to-do).

**Quiet**: Waiting on them because of an outgoing Interaction older than a set number of days; a pending Follow-up is not Quiet. (user) _Avoid_: Ghosted (that is a `lost` Stage, an outcome).

**Role**: a kind of work, one option of the Roles Option list. An Application's Role says what job it is for; a Contact's link to an Organization has one for what they do there, and a Contact's Role starter field their usual one; all pick from the one list. A posting's own wording or job description goes in the Application's notes. (user, 2026-11-19; decisions D1) _Avoid_: Job title, Position.

**Hiring role**: a Contact's part in one Application's hiring (recruiter, hiring manager, interviewer, ...), from the Hiring Roles Option list; set on the link between them, not on the Contact. _Avoid_: Role (a kind of work, from the Roles list).

**Interaction**: one dated touch with one or more Contacts and/or about one or more Applications or Organizations. Has a kind (message, call, meeting), a medium from an Option list (email, LinkedIn, WhatsApp, phone, in person, ...) and a direction (outgoing or incoming). Drives Waiting, Quiet and response stats; a Contact's last contact is derived from it. (user) _Avoid_: Touch, Activity, Message, Reply (an incoming message).

**Interview step**: one step of an Application's hiring process (intro, technical, home assignment, HR, final, ...), added as it becomes known. Total count unknown unless entered. Belongs to the Application, never the Organization. (user) _Avoid_: Round, Stage (that is the pipeline column).

**Tag**: a user-defined label from one global set, usable on any entity. (user) _Avoid_: Category, Label.

**Calendar**: the one editable time view (Day, Week, Month) showing every dated item: Blocks, Tasks, Interview steps, due Follow-ups. Drag, resize, click to edit or create. Also a view type on any entity list with a date. (user) _Avoid_: Schedule.

**Routine**: the per-weekday template of Blocks that lays out each day; any single day can be edited without changing the Routine. (user) _Avoid_: Schedule.

**Block**: a timed slot in the week with a focus ("Outreach 09:00-10:00"), optionally with a Target, notes and links to any entity (e.g. which Project). Any single occurrence can be moved, retyped or annotated. (user) _Avoid_: Time block, Slot.

**Target**: a count a Block aims for ("5 messages"). Auto-counted from real activity where the Block maps to one (outgoing Interactions, new Applications); manual counter otherwise. (user) _Avoid_: Goal, Quota.

**Task**: a to-do, one-off or recurring, on a day or inside a Block; may link to any entity. (user) _Avoid_: Todo, Action item.

**Document**: any file in the one Docs library, with a kind (CV, cover letter, job description, ...). Every Document can have versions; a link to a Document (from an Application, Project, ...) pins one version. Can be uploaded and downloaded. (user) _Avoid_: Attachment, File.

**CV**: a Document of kind CV. An Application links to the exact CV version sent. (user) _Avoid_: Resume.

**Project**: one of the user's own projects, kept as a reference to link and pitch: description, links, tags, Documents, talking points. Not managed: no status, to-dos or progress. (user) _Avoid_: Portfolio item.

**Source**: how an Application came about: a channel (referral, LinkedIn, agency, ...) plus optionally the referring Contact. Not built in: preinstalled custom fields on Applications (Source, Referred By) over an ordinary Source Channels list. (user, 2026-11-18; Referring organization dropped 2026-11-19) _Avoid_: Origin.

**Starter field**, **starter option**: a custom field, or a built-in list's option, that a fresh install brings, declared in `starterFields` and `starterOptions` (`packages/shared`). Ordinary in every way: rename, retype, reorder or delete it. _Avoid_: preset, default field, preinstalled field.

**Option list**: a user-editable list of values a field picks from (Stages, Work Modes, Source Channels, Organization Kinds, Contact Kinds, Interaction mediums, ...): add, rename, reorder, color, quick-add from any picker. (user) _Avoid_: Enum (fixed in code), Lookup, Dropdown.

**Fixed list**: a set of values the app's logic reads (Stage categories, Interaction kinds and directions), declared in code and shown read-only under Built-In on Fields & Lists. _Avoid_: Option list (the user edits those), Enum.

**Fields & Lists**: the config page for record fields, Stages, Lists, Colors and Built-In. The design reference and old commits call it Customize. _Avoid_: Customize.

**Colors**: the editable set of colors every colored thing in the app picks from, and its section in Fields & Lists; capitalized only as that place, "color" stays lowercase for any one color. Code name `palette` (table, list slug, `terms.palette`). (user) _Avoid_: Theme.

**Mention**: an @ reference to any record inside a rich-text field, shown with the record's current name and linking to it. The record it points at lists the mentioning records under "Mentioned In" (its backlinks). (user) _Avoid_: Tag, Link (a Link is a set relation between two records).

**UI label**: where the UI word differs from the code name: a field's `kind` is shown as "Type"; the `list` kind is "List", capital L in sentences too (`terms.select`); `several` is "Allow Multiple"; `palette` is "Colors"; a record's `notes` field is "Notes" on every record type, so no custom field may take that name there. Names take title capitals ("Built-In", "Fields & Lists"). Code names never show as text (2026-11-15). (user)

**Custom field**: a field the user adds to an entity type from the UI; works like a built-in field in forms, lists, views and export. (user) _Avoid_: Property, Attribute.

**Saved view**: a named list state (search, filters, sort, group, view type, columns) kept per entity type and switched from the list's tab row. "All" is the unsaved default, not a saved view. (Decisions D73.) _Avoid_: Filter set, Preset, Layout.

**View type**: how a list draws its records: table today; kanban and calendar later. Part of a saved view. The Pipeline is a kanban view of Applications grouped by Stage. _Avoid_: Layout, Mode.

**Column**: a field a list's table shows, chosen per view; the default set is the built-ins plus custom fields with "Show in Table". A Stage is not a column. _Avoid_: Stage (for a table column).

**Widget**: one self-contained Dashboard tile (Waiting on me, a saved view, a sticky note, ...), added, moved and resized by the user. (user) _Avoid_: Card, Panel.

**Planner**: the Workspace page for planning one week: day summary, week goals, focus Applications, last-week review, and the Routine template. Time itself is edited on the Calendar. (user) _Avoid_: Schedule, Week view (that is a Calendar view).

**Archived**: a record hidden from lists, the Dashboard and Notifications by default, never deleted, restorable from its page or the Archive page. (user) _Avoid_: Deleted, Closed (an Application's outcome is its Stage category).

**Notification**: one item in the Notifications inbox saying something needs the user (Follow-up due, Quiet, reply owed, daily digest, upcoming Interview step), derived from the data; can be read, unread or dismissed. In-app only. (user) _Avoid_: Alert.
