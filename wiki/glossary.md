# Glossary

_Cap: 80 lines._

Terms are the user's. Terms for features not built yet say what the user asked for.

**Application**: one candidacy at an Organization, from first interest to outcome. Applying again later is a new Application. _Avoid_: Opportunity, Job.
**Organization**: any org in the job hunt (employer, bootcamp, agency). Any kind can have Applications. _Avoid_: Company.
**Contact**: a person in the network. On an Application the section reads "People". _Avoid_: Person, Lead.
**Stage**: a user-editable pipeline column an Application sits in. _Avoid_: Status, Column.
**Stage category**: the fixed meaning behind a Stage: `open` (not applied yet), `active`, `won`, `lost`. Logic reads it, never the name.
**Stage history**: the dated Stages an Application has been in (decisions D74). _Avoid_: Timeline, Activity.
**Applied**: when an Application was applied, read from Stage history (decisions D77). Not the Stage of that name.
**Follow-Up**: a date, with optional time and note, on an Application or Contact. _Avoid_: Reminder, Snooze, Task.
**Note**: the user's own note on the Notes page: a title and text with @ mentions, on no record (decisions D88). Not a record's notes box. _Avoid_: Document, Memo, Page.
**Reminder**: a Note with a date, an optional time and Repeat; due, it shows in the Notifications inbox and can be marked Done (decisions D88). Not a Follow-Up. _Avoid_: Follow-Up, Task, Alert.
**Sticky Note**: the Dashboard Widget that shows one Note and edits it in place (decisions-dashboard D89). _Avoid_: Note Widget, Memo.
**Quiet**: an open Application with no Interaction or Stage change past Quiet After days, no future Follow-Up and no planned Interaction (decisions-follow-ups D106). Contacts never go Quiet. _Avoid_: Ghosted (a `lost` Stage).
**Needs You**: an Application's Follow-Up Due or Quiet; the `waiting` column. _Avoid_: Waiting, Ball in court.
**Thread**: the run of Interactions behind a record's due Follow-Up or Quiet. A Contact and an Application on one latest Interaction are one Thread, one row in a Widget. _Avoid_: Conversation.
**Notification**: one line in the inbox saying a record needs the user, derived on each read (decisions-dashboard D82). Only its read and dismissed state is stored. _Avoid_: Alert.
**Digest**: the one Notification a day, from Digest Time, that counts the others. _Avoid_: Summary, Daily email.
**Relevance**: the default sort of Applications and Contacts. _Avoid_: Priority.
**Role**: a kind of work, an option of the one Roles list. _Avoid_: Job title, Position.
**Hiring role**: a Contact's part in one Application's hiring, set on their link. _Avoid_: Role.
**Interaction**: one dated touch with Contacts or about Applications or Organizations. _Avoid_: Touch, Activity, Message.
**Medium**: how an Interaction went (email, LinkedIn). _Avoid_: Channel (a Source's).
**Planned Interaction**: an Interaction dated in the future. _Avoid_: Scheduled, Reminder.
**Interview step**: one step of an Application's hiring process. _Avoid_: Round, Stage.
**Calendar**: the one place time is edited (Day, Week, Month); also a view type on a list with a date. _Avoid_: Schedule.
**Routine**: the Routine Blocks, set in the Planner's dateless week; each shows on the Calendar every week from the day it was set (decisions-calendar D95). _Avoid_: Schedule, Template.
**Routine Block**: one Block of the Routine, at one time on one or more weekdays; `routine` in code. A day of it changed on the Calendar becomes an ordinary Block. _Avoid_: Template block.
**Planner**: the Workspace page holding the Routine and the Goals (`/planner`). _Avoid_: Week plan.
**Block**: time the user placed on the Calendar, with a name ("Outreach 09:00-10:00"); may repeat. _Avoid_: Time block, Slot, Event.
**Repeat**: the one rule a Reminder, Task or Block repeats by: every N days, weeks on chosen weekdays, or months, with an optional end day (decisions D109). _Avoid_: Recurrence.
**Series**: a repeating Block, Routine or not, one record whose days are worked out on read; a deleted day, or a changed day of a non-Routine one, is a Block naming it (decisions-calendar D95). _Avoid_: Recurring event.
**Occurrence**: one day of a Series or of a repeating Task or Reminder; a code word, the UI says "Block" ("This Block"). _Avoid_: Instance.
**Scope question**: the alert asking which Blocks of a Series a change reaches: This Block, This and Following Blocks, All Blocks; the code's scopes `day`, `after`, `all`. Never asked on a Routine day. _Avoid_: Applies To.
**Goal**: a weekly number for one activity, either counted by the app ("10 Applications a week") or named and counted by hand with + and − ("Gym, 3 a week") (decisions-calendar D97). _Avoid_: Target, Quota.
**Task**: a to-do the user ticks, with an optional day and time; with a time it rings as a Reminder does (decisions-calendar D96). _Avoid_: Todo.
**To Do**: the Tasks page's starter saved view, Status is Open. _Avoid_: Todo, Inbox.
**To Do order**: the one order of Tasks and Reminders everywhere: by day, then time, then oldest made first (`toDoOrder`); in lists done ones last. _Avoid_: Due order.
**Today Widget**: the Dashboard Widget titled Today: today's Blocks in time order (decisions-dashboard D110). The Top Band's landmark is Summary, so the two never share a name. _Avoid_: Today's Plan, Agenda.
**Tasks Widget**: the Dashboard Widget titled Tasks: open Tasks in To Do order with ticks, tied to no saved view (decisions-dashboard D110).
**Goals Widget**: the Dashboard Widget titled Goals: each Goal on against its number for this week or last, with + and − on hand Goals.
**Timeline**: the Dashboard Widget that draws today's Calendar column read-only; a press opens the Calendar (decisions-dashboard D110). Not Stage history. _Avoid_: Agenda, Day Widget.
**Dashboard**: the home page at `/`: a Top Band over Widgets in Main and side columns, arranged in Edit mode. _Avoid_: Home, Overview.
**Widget**: one Dashboard tile. _Avoid_: Card, Panel.
**Edit mode**: the Dashboard while Edit Dashboard is on: cards move on a draft (decisions-dashboard D92); its panel or phone sheet is Dashboard Options. _Avoid_: Layout menu.
**Main**: the Dashboard's middle zone, one to three Main Columns; `home: "main"`. _Avoid_: Center, Grid.
**Side column**: the Left Column or Right Column beside Main, picked in Side Columns; `sides` and `home` in code. _Avoid_: Sidebar (the app's nav).
**Top Band**: the strip above the board: greeting, numbers or New buttons, Framed or On Page; `band` in code. _Avoid_: Header, Hero.
**Width**: a Main card's One, Two or Three Columns (`width` 1 to 3). _Avoid_: Span, Size, Small or Large.
**Widget Heights**: how Main lays out cards: Even Rows, Masonry or Stacks; `heights` in code. _Avoid_: Layout mode.
**Folded**: a side card drawn in Main because its side column is off or does not fit the width; it goes home when the side shows again.
**Dashboard layout**: side columns, Main Columns, Widget Heights, the Top Band and each Widget's place, width and settings. "Layout" names only this, never a View type.
**Archived**: hidden by default, never deleted, restorable. _Avoid_: Deleted, Closed.
**Document**: a file in the Docs library, with versions. _Avoid_: Attachment, File.
**CV**: a Document of kind CV. _Avoid_: Resume.
**Project**: one of the user's own projects, kept to link and pitch. _Avoid_: Portfolio item.
**Source**: how an Application came about: a channel and optionally a referring Contact. _Avoid_: Origin.
**Custom field**: a field the user adds to an entity type. _Avoid_: Property, Attribute.
**Starter field**: a custom field a fresh install brings; ordinary in every way. _Avoid_: preset, default field.
**Option list**: a user-editable list of values a field picks from. _Avoid_: Enum, Lookup, Dropdown.
**Fixed list**: values the app's logic reads, declared in code. _Avoid_: Option list, Enum.
**Fields & Lists**: the config page for fields and lists. _Avoid_: Customize (its old name in the design).
**Profile**: the user's own details (name, links, targets, salary) in Settings, Profile, one per install (decisions D87). Not a Contact. _Avoid_: Account, About Me.
**Colors**: the editable set every colored thing picks from; `palette` in code. _Avoid_: Theme.
**Search or Create**: the menu opened by Ctrl+K or a page bar, sidebar or phone button: finds records, runs New, Go to and Actions rows. Code: `commands/`, `CommandMenu`. `palette` there means Colors. _Avoid_: Command palette.
**UI label**: a UI word that differs from the code name (`kind` is "Type", `several` is "Allow Multiple"). Code names never show as text.
**Mention**: an @ reference to a record in rich text. _Avoid_: Tag, Link.
**Links**: a Block's or Task's field holding any number of records of any linkable type, in order (`recordLinks` kind, `record_links` table). _Avoid_: Relation, Linked records.
**Saved view**: a named list state per entity type, kept as soon as the user changes it. "All" is one too, but only its look is kept; its filters stay unsaved. _Avoid_: Filter set, Preset.
**View type**: how a list draws its records: table or board (`kanban` in code). _Avoid_: Layout, Mode.
