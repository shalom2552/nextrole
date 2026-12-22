# Roadmap

Human-readable progress tracker. Each ticket is a GitHub issue on [shalom2552/nextrole](https://github.com/shalom2552/nextrole/issues). Checked boxes are closed issues.

> [!NOTE]
> Agents: when you close a ticket, check its box here and commit the change.

---

## Phase 0 — Skeleton

Empty app, dev environment, persistent data, tailnet access. Proves the stack and conventions before any features.

- [x] #1 Pick the stack
- [x] #2 Docker dev environment with an empty app
- [x] #3 Test and lint commands
- [x] #4 Persistent database with migrations
- [x] #5 Automatic database backups
- [x] #6 Tailnet access over HTTPS
- [x] #7 Installable PWA
- [x] #8 App shell with navigation and theme

## Phase 1 — CRM core

Foundations first (registry, undo, settings, Option lists, notes, custom fields), then Organizations, Contacts, Applications, Stages, Sources, Interactions, Pipeline, Quiet, Notifications, customizable Dashboard, Profile, Archive. The daily driver.

- [x] #9 Phase 1 data model
- [x] #60 Entity-type registry and shared package
- [x] #61 Undo and change journal
- [x] #62 Settings store and Settings page
- [x] #63 Option lists and Palette
- [x] #64 Rich-text notes field
- [x] #10 Organizations
- [x] #11 Contacts
- [x] #12 Relation picker and dated Contact-Organization links
- [x] #65 @mentions and backlinks
- [x] #66 Custom fields
- [x] #13 List toolkit: search and sort
- [x] #14 List toolkit: filter and group
- [x] #15 List toolkit: saved views
- [x] #16 Stages settings
- [x] #17 Applications
- [x] #67 People on an Application
- [x] #18 Source channels and Application Source
- [x] #19 Stage history
- [x] #90 Preinstalled custom fields for every record type
- [x] #73 Bulk actions
- [x] #20 Kanban view type and Pipeline
- [x] #92 Phone Display drawer keeps its top rows; no count on phones or the Pipeline
- [x] #93 Show and hide kanban columns, and choose card fields
- [x] #94 Pipeline menus and stage order from the board
- [x] #95 Date filters relative to today
- [x] #96 Applied date on Applications
- [x] #21 Interactions
- [x] #74 Message templates (not planned)
- [x] #22 Waiting on me, Waiting on them, Quiet
- [x] #75 Notifications inbox and reminder settings
- [x] #98 Color switch for option lists
- [x] #97 Filter and group by relation fields
- [x] #68 Dashboard layout and Widget base
- [x] #23 Dashboard v1
- [x] #69 Sticky note Widget
- [x] #70 Saved view Widget
- [x] #100 Quick buttons on Dashboard Widget rows
- [x] #101 Speed and scale across the app: measured audit, quick fixes, smoother screens
- [x] #71 Light theme and theme switch
- [x] #72 Profile in Settings and the sidebar profile button
- [x] #99 Reminders of their own
- [x] #24 Command palette
- [x] #76 Archive
- [x] #25 Mobile quick capture: log an Interaction
- [x] #26 Export and import all data

## Phase 2 — Calendar

Blocks and the Routine, Tasks and Goals on one editable Calendar (Day, Week, Month), Dashboard Widgets for today, Tasks and Goals, and busy times from another calendar. Run the day and the week from inside the app. Ordered so each step is usable: the day first, then Tasks, then the repeating week, then Goals, then extras.

- [x] #27 Phase 2 data model
- [x] #107 Dated fields in the registry
- [x] #29 Calendar page with Week view and Blocks
- [x] #114 Archive tabs swipe like Settings
- [x] #33 Tasks
- [x] #37 Today Widget
- [x] #109 Tasks Widget
- [x] #30 Calendar Day view
- [x] #31 Repeating Blocks
- [x] #34 Recurring Tasks
- [x] #115 Calendar List view
- [x] #117 Smaller first load: split the web bundle
- [x] #35 Goals
- [x] #116 Goals counted by hand
- [x] #110 Goals Widget
- [x] #77 Planner: the week's Routine
- [x] #112 Focus on Applications (not planned)
- [x] #32 Block notes
- [x] #120 Task Status: one editable list, in step with the tick
- [x] #108 Calendar Month view
- [x] #121 Notifications on the phone and in the browser
- [x] #48 Calendar view type
- [x] #80 Busy times from another calendar
- [ ] #118 Note page as a document, with markdown in and out
- [ ] #119 Lighter screens: measure drawing speed, then fix what is slow
- [ ] #122 Edit records from the table
- [x] #106 Settings: Calendar (in #29)
- [x] #38 Mobile quick capture: tick a Block or Task (in #109)
- [x] #36 Targets auto-counted from activity (in #35)
- [x] #111 Week Goals Widget (in #110)
- [x] #78 Planner: last-week review (not planned)
- [x] #28 Generic entity links (in #27)

## Phase 3 — Docs

Document library with versions, CV links on Applications. Keep every version that was sent.

- [ ] #39 Phase 3 data model and file storage
- [ ] #40 Docs library
- [ ] #41 Document versions
- [ ] #42 Backups include Document files
- [ ] #43 Export includes Document files
- [ ] #44 Link Document versions to Applications

## Phase 4 — Interview steps

Interview tracking on Applications, Calendar and Dashboard.

- [ ] #45 Phase 4 data model
- [ ] #46 Interview steps on Applications
- [ ] #47 Interview steps on the Calendar and Dashboard
- [ ] #81 Interview step prep and debrief
- [ ] #82 Offer comparison

## Phase 5 — Projects and Tags

Cross-cutting organization: Projects referenced from Applications and Documents, Tags on anything.

- [ ] #49 Phase 5 data model
- [ ] #50 Projects
- [ ] #51 Project links
- [ ] #52 Tags
- [ ] #53 Tag filter in the list toolkit

## Phase 6 — Stats

Know what works: weekly output, pipeline conversion, response rates.

- [ ] #54 Phase 6 stats definitions
- [ ] #55 Stats page: weekly output
- [ ] #56 Pipeline conversion stats
- [ ] #57 Response rate by Source
- [ ] #58 Response rate by CV version
- [ ] #59 Dashboard key stats widget
- [ ] #83 Activity heatmap and streaks

## Phase 7 — Polish

Touch gestures on the phone, a first run that guides an empty workspace, and a public demo.

- [ ] #84 Touch drag and long-press menus
- [ ] #125 Several saved Dashboards
- [ ] #85 Onboarding and empty states
- [ ] #86 Fill a new Application from a job URL
- [ ] #103 Help page and an API reference for agents
- [x] #91 Serve the built app by default, dev server on its own command
- [ ] #105 Run the app without Tailscale
- [ ] #79 Calendar export and subscribe feed
- [ ] #89 Static demo on GitHub Pages
- [ ] #104 Language setting, Hebrew and right-to-left layout
- [ ] #102 Lists answered by the server, for very many records (optional)
- [ ] #113 Clean up before release: remove what only development needed
- [ ] #123 Backups and restore in Settings
- [ ] #126 Rethink and redesign Settings
- [ ] #124 Updates that keep the data
